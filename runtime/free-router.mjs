// E2E only. The Patron container gets a disposable capability, never the upstream key.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const API = 'https://openrouter.ai/api/v1';
const FREE = 'openrouter/free';
const allowed = new Set(['model', 'messages', 'tools', 'stream', 'max_tokens', 'usage']);
function requireSafe(value) {
  if (!value) throw new Error('Rejected E2E routing input');
}

export function assertFreeCatalog(catalog) {
  const match = catalog?.data?.filter(model => model.id === FREE);
  requireSafe(match?.length === 1);
  const prices = match[0].pricing;
  requireSafe(prices?.prompt === '0' && prices.completion === '0'
    && Object.values(prices).every(value => value === '0'));
}

export function freeRequest(body) {
  requireSafe(body && Object.keys(body).every(key => allowed.has(key)));
  // Includes the native lightweight title request. Only the free ID leaves this service.
  requireSafe([FREE, 'google/gemini-3-flash-preview'].includes(body.model));
  requireSafe(Array.isArray(body.messages) && body.messages.length > 0);
  for (const msg of body.messages) {
    requireSafe(['user', 'assistant', 'tool', 'system'].includes(msg.role));
    requireSafe(typeof msg.content === 'string' || (msg.content === null && msg.role === 'assistant'));
    requireSafe(Object.keys(msg).every(key => ['role', 'content', 'tool_calls', 'tool_call_id'].includes(key)));
  }
  requireSafe(body.tools === undefined || (Array.isArray(body.tools)
    && body.tools.every(tool => tool.type === 'function' && typeof tool.function?.name === 'string')));
  requireSafe(typeof body.stream === 'boolean' && Number.isSafeInteger(body.max_tokens)
    && body.max_tokens > 0 && body.max_tokens <= 65536 && body.usage?.include === true);
  return {
    ...body, model: FREE, usage: { include: true },
    provider: { max_price: { prompt: 0, completion: 0 } },
  };
}

export async function freeRouter({ key, token, request = fetch }) {
  requireSafe(typeof key === 'string' && /^sk-or-[A-Za-z0-9_-]+$/.test(key));
  requireSafe(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token));
  const models = await request(API + '/models', { redirect: 'error', signal: AbortSignal.timeout(20000) });
  requireSafe(models.ok);
  assertFreeCatalog(await models.json());

  return createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') return res.writeHead(204).end();
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return res.writeHead(404).end();
    if (req.headers.authorization !== 'Bearer ' + token) return res.writeHead(401).end();
    let upstream = false;
    try {
      const parts = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        requireSafe(size <= 4 * 1024 * 1024);
        parts.push(chunk);
      }
      const input = JSON.parse(Buffer.concat(parts).toString('utf8'));
      const body = freeRequest(input);
      upstream = true;
      const response = await request(API + '/chat/completions', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(180000),
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      console.log(JSON.stringify({ model: FREE, auxiliary: input.model !== FREE,
        stream: body.stream, status: response.status }));
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        return res.writeHead(response.status === 429 ? 429 : 502).end();
      }
      res.writeHead(200, { 'content-type': body.stream ? 'text/event-stream' : 'application/json' });
      await pipeline(Readable.fromWeb(response.body), res);
    } catch {
      if (!res.headersSent) res.writeHead(upstream ? 502 : 400).end();
      else res.destroy();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const key = readFileSync('/run/secrets/openrouter', 'utf8').trim();
  const router = await freeRouter({ key, token: process.env.ROUTER_TOKEN });
  router.listen(8080, '0.0.0.0');
}
