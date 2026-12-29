import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as createTLS } from 'node:https';
import { isIP } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loopback } from '../../runtime/accounts.mjs';

export function origins(config) {
  const ui = loopback(config.FRONTEND_PORT ?? '3100');
  const gateway = loopback(config.SUPABASE_PORT ?? '8800');
  const services = config.NEXT_PUBLIC_SUPABASE_URL;
  const fail = () => { throw new Error('Expected isolated test origins'); };
  if (config.FRONTEND_URL !== ui || ui === gateway || typeof services !== 'string'
      || config.NEXT_PUBLIC_API_BASE_URL !== services + '/backend') fail();
  if (services !== gateway) {
    let url;
    try { url = new URL(services); } catch { fail(); }
    const host = url.hostname;
    if (services !== 'https://' + host || isIP(host) || host.length > 253 || !host.includes('.')
        || host.split('.').some(s => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s))) fail();
  }
  return {ui,services,gateway};
}

function certificate(host) {
  const dir = mkdtempSync(join(tmpdir(),'patron-browser-'));
  try {
    execFileSync('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
      '-nodes','-days','1','-subj','/CN=Patron E2E','-addext','subjectAltName=DNS:' + host,
      '-keyout','key','-out','cert'],{cwd:dir,env:{PATH:process.env.PATH},stdio:'pipe'});
    return {key:readFileSync(join(dir,'key')),cert:readFileSync(join(dir,'cert'))};
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

// HTTPS bundles must still contact only this stack. The proxy accepts one
// CONNECT authority and terminates it here. It has no upstream DNS lookup.
export async function browserNetwork(config) {
  const {services,gateway} = origins(config);
  const args = ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-quic'];
  if (gateway === services) return {options:{args},close:async () => {}};

  const {hostname} = new URL(services);
  const target = new URL(gateway);
  const tls = certificate(hostname);
  const spki = new X509Certificate(tls.cert).publicKey.export({type:'spki',format:'der'});
  args.push('--ignore-certificate-errors-spki-list=' + createHash('sha256').update(spki).digest('base64'));
  const server = createTLS(tls, (req,res) => {
    if (req.headers.host !== hostname || req.socket.servername !== hostname
        || !/^\/(?:auth\/v1|rest\/v1|backend)\//.test(req.url)) {
      res.writeHead(403).end();
      return;
    }
    const local = request({hostname:'127.0.0.1',port:target.port,method:req.method,
      path:req.url,headers:req.headers,agent:false}, response => {
      res.writeHead(response.statusCode,response.headers);
      response.on('error',() => res.destroy()).pipe(res);
    });
    local.on('error',() => res.destroy());
    res.on('close',() => local.destroy());
    req.on('error',() => local.destroy()).pipe(local);
  });
  const sockets = new Set();
  const proxy = createServer((_req,res) => res.writeHead(403).end());
  proxy.on('connection',socket => {
    sockets.add(socket);
    socket.on('close',() => sockets.delete(socket));
  });
  proxy.on('connect',(req,socket,head) => {
    if (req.url !== hostname + ':443') return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) socket.unshift(head);
    server.emit('connection',socket);
  });
  proxy.listen(0,'127.0.0.1');
  await once(proxy,'listening');
  const options = {args,proxy:{server:loopback(String(proxy.address().port)),bypass:'127.0.0.1'}};
  return {options, async close() {
    const closed = once(proxy,'close');
    proxy.close();
    for (const socket of sockets) socket.destroy();
    await closed;
  }};
}
