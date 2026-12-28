import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';

const root = fileURLToPath(new URL('..', import.meta.url));
const patchPath = join(root, 'changes/url.patch');
const patch = readFileSync(patchPath, 'utf8');

const ADAPTER_FILES = [
  'backend/src/lib/llm/claude.ts',
  'backend/src/lib/llm/gemini.ts',
  'backend/src/lib/llm/openai.ts',
  'backend/src/lib/llm/openrouter.ts',
  'backend/src/lib/llm/provider-base.ts',
];

let tempRoot;
let appliedDir;
let resolveProviderBaseUrl;
let sources;

before(async () => {
  const workDir = join(root, '.work');
  mkdirSync(workDir, { recursive: true });
  tempRoot = mkdtempSync(join(workDir, 'url-test-'));
  appliedDir = join(tempRoot, 'patron');
  mkdirSync(appliedDir, { recursive: true });

  const archive = execFileSync(
    'git',
    ['-C', join(root, 'patron'), 'archive', 'HEAD', 'backend/src/lib/llm'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  execFileSync('tar', ['-xf', '-', '-C', appliedDir], { input: archive });
  execFileSync('git', ['-C', appliedDir, 'init', '-q']);
  execFileSync('git', ['-C', appliedDir, 'apply', '--check', patchPath]);
  execFileSync('git', ['-C', appliedDir, 'apply', patchPath]);

  const helperPath = join(appliedDir, 'backend/src/lib/llm/provider-base.ts');
  const helperSource = readFileSync(helperPath, 'utf8');
  const js = stripTypeScriptTypes(helperSource, { mode: 'strip' });
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
  ({ resolveProviderBaseUrl } = await import(moduleUrl));

  sources = Object.fromEntries(
    ADAPTER_FILES.map((file) => [
      file,
      readFileSync(join(appliedDir, file), 'utf8'),
    ]),
  );
});

after(() => {
  if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
});

test('patch only changes the four adapters and adds the base helper', () => {
  const paths = [...patch.matchAll(/^diff --git a\/(.+?) b\/(.+)$/gm)]
    .map((match) => {
      assert.equal(match[1], match[2]);
      return match[1];
    })
    .sort();

  assert.deepEqual(paths, [...ADAPTER_FILES].sort());
});

test('unset or blank input keeps SDK defaults', () => {
  for (const raw of [undefined, '', '   ', '\n\t\r ']) {
    assert.equal(resolveProviderBaseUrl('OPENAI_BASE_URL', raw), undefined);
  }
  assert.equal(resolveProviderBaseUrl('ANTHROPIC_BASE_URL', undefined), undefined);
});

test('trims trailing slashes and preserves protocol, port and path', () => {
  const cases = [
    ['http://localhost:3001', 'http://localhost:3001'],
    ['http://localhost:3001/', 'http://localhost:3001'],
    ['https://example.com', 'https://example.com'],
    ['https://example.com/', 'https://example.com'],
    ['https://example.com/base/path', 'https://example.com/base/path'],
    ['https://example.com/base/path/', 'https://example.com/base/path'],
    ['https://example.com/base/path///', 'https://example.com/base/path'],
    ['http://127.0.0.1:54321/rest/v1/', 'http://127.0.0.1:54321/rest/v1'],
    ['https://[::1]:3000/api/', 'https://[::1]:3000/api'],
    ['https://example.com/%20encoded/path/', 'https://example.com/%20encoded/path'],
  ];

  for (const [input, expected] of cases) {
    assert.equal(
      resolveProviderBaseUrl('OPENAI_BASE_URL', input),
      expected,
      input,
    );
  }
});

test('keeps original default endpoints and suffixes including /responses and /credits', () => {
  const openaiDefault = resolveProviderBaseUrl('OPENAI_BASE_URL', undefined)
    ?? 'https://api.openai.com/v1';
  assert.equal(`${openaiDefault}/responses`, 'https://api.openai.com/v1/responses');

  const openaiCustom = resolveProviderBaseUrl(
    'OPENAI_BASE_URL',
    'https://gateway.example.com/openai/v1/',
  );
  assert.equal(
    `${openaiCustom}/responses`,
    'https://gateway.example.com/openai/v1/responses',
  );

  const routerDefault = resolveProviderBaseUrl('OPENROUTER_BASE_URL', undefined)
    ?? 'https://openrouter.ai/api/v1';
  assert.equal(
    `${routerDefault}/chat/completions`,
    'https://openrouter.ai/api/v1/chat/completions',
  );
  assert.equal(
    `${routerDefault}/credits`,
    'https://openrouter.ai/api/v1/credits',
  );

  const routerCustom = resolveProviderBaseUrl(
    'OPENROUTER_BASE_URL',
    'https://gateway.example.com/router/api/v1/',
  );
  assert.equal(
    `${routerCustom}/chat/completions`,
    'https://gateway.example.com/router/api/v1/chat/completions',
  );
  assert.equal(
    `${routerCustom}/credits`,
    'https://gateway.example.com/router/api/v1/credits',
  );

  const gemini = resolveProviderBaseUrl(
    'GOOGLE_GEMINI_BASE_URL',
    'https://gateway.example.com/gemini/',
  );
  assert.equal(gemini, 'https://gateway.example.com/gemini');

  const anthropic = resolveProviderBaseUrl(
    'ANTHROPIC_BASE_URL',
    'https://gateway.example.com/anthropic/',
  );
  assert.equal(anthropic, 'https://gateway.example.com/anthropic');
});

test('rejects invalid URLs, credentials, query, fragment and unsafe input without leaking values', () => {
  const invalid = [
    'not-a-url-LEAKINVALID',
    '//example.com',
    'http://',
    'http:///path',
    'ftp://example.com/file?LEAK=1',
    'file:///etc/passwd',
    'javascript:LEAK',
    'data:text/plain,LEAK',
    'https://user:LEAKPASS@example.com',
    'https://LEAKUSER@example.com',
    'https://:LEAKPASS@example.com',
    'https://@example.com',
    'https://example.com/?LEAKQUERY=1',
    'https://example.com?LEAKQUERY=1',
    'https://example.com/?',
    'https://example.com/#LEAKHASH',
    'https://example.com/#',
    'https://example.com/\nLEAKNEWLINE',
    'https://example.com/\n',
    'https://example.com/\tLEAKTAB',
    'https://example.com/ LEAKSPACE',
    'https://example.com/\r\n',
    'https://example.com\\LEAKBACKSLASH',
    'https://example.com:99999',
    'https://example.com:abc',
    ' https://example.com',
    'https://example.com ',
  ];

  for (const value of invalid) {
    assert.throws(
      () => resolveProviderBaseUrl('OPENAI_BASE_URL', value),
      (error) => {
        assert.match(error.message, /OPENAI_BASE_URL/);
        assert.ok(!error.message.includes('LEAK'), `leaked URL material: ${error.message}`);
        assert.ok(!error.message.includes(value), `message contains rejected URL: ${error.message}`);
        return true;
      },
    );
  }

  for (const value of [null, 42, true, {}, []]) {
    assert.throws(
      () => resolveProviderBaseUrl('OPENAI_BASE_URL', value),
      (error) => {
        assert.match(error.message, /OPENAI_BASE_URL/);
        return true;
      },
    );
  }
});

test('adapters read only the four base URL envs and wire them into original request paths', () => {
  const claude = sources['backend/src/lib/llm/claude.ts'];
  assert.match(claude, /import \{ resolveProviderBaseUrl \} from "\.\/provider-base";/);
  assert.match(claude, /"ANTHROPIC_BASE_URL",\s*process\.env\.ANTHROPIC_BASE_URL/);
  assert.match(claude, /\.\.\.\(baseURL \? \{ baseURL \} : \{\}\)/);
  assert.match(claude, /new Anthropic\(\{\s*apiKey: apiKeyValue,/);

  const gemini = sources['backend/src/lib/llm/gemini.ts'];
  assert.match(gemini, /import \{ resolveProviderBaseUrl \} from "\.\/provider-base";/);
  assert.match(gemini, /"GOOGLE_GEMINI_BASE_URL",\s*process\.env\.GOOGLE_GEMINI_BASE_URL/);
  assert.match(gemini, /\.\.\.\(baseUrl \? \{ httpOptions: \{ baseUrl \} \} : \{\}\)/);
  assert.match(gemini, /apiKey: apiKey\(override\)/);

  const openai = sources['backend/src/lib/llm/openai.ts'];
  assert.match(openai, /const OPENAI_DEFAULT_BASE_URL = "https:\/\/api\.openai\.com\/v1";/);
  assert.match(openai, /resolveProviderBaseUrl\("OPENAI_BASE_URL", process\.env\.OPENAI_BASE_URL\)/);
  assert.match(openai, /fetch\(`\$\{baseUrl\}\/responses`, \{/);
  assert.ok(!openai.includes('https://api.openai.com/v1/responses'));
  assert.match(openai, /function apiKey/);

  const openrouter = sources['backend/src/lib/llm/openrouter.ts'];
  assert.match(openrouter, /const OPENROUTER_DEFAULT_BASE_URL = "https:\/\/openrouter\.ai\/api\/v1";/);
  assert.match(openrouter, /"OPENROUTER_BASE_URL",\s*process\.env\.OPENROUTER_BASE_URL/);
  assert.equal(
    openrouter.match(/fetch\(`\$\{openRouterBaseUrl\(\)\}\/chat\/completions`, \{/g)?.length,
    2,
  );
  assert.equal(
    openrouter.match(/fetch\(`\$\{openRouterBaseUrl\(\)\}\/credits`, \{/g)?.length,
    1,
  );
  assert.ok(!openrouter.includes('const OPENROUTER_URL'));
  assert.ok(!openrouter.includes('const OPENROUTER_CREDITS_URL'));
  assert.match(openrouter, /function apiKey/);
});
