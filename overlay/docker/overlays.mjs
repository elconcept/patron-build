import path from 'node:path';
import { fileURLToPath } from 'node:url';

const recipeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const script = name => path.join(recipeRoot, 'scripts', name);
const command = name => ({ command: process.execPath, args: [script(name), '{root}'] });
const verify = name => ({ command: process.execPath, args: ['--experimental-vm-modules', script(name), '{root}'] });

// Each feature is optional. Its failed candidate is discarded before the next starts.
export const sourceOverlays = [
  { id: 'web-origin', commands: [command('configure-web-origin.mjs')], verify: [verify('verify-web-origin.mjs')] },
  { id: 'web-auth', commands: [command('configure-web-auth.mjs')], verify: [verify('verify-web-auth.mjs')] },
  { id: 'project-chat-errors', commands: [command('configure-project-chat-errors.mjs')], verify: [verify('verify-project-chat-errors.mjs')] },
  { id: 'models-and-providers', commands: [command('configure-model-catalog.mjs'), command('configure-provider-urls.mjs'), command('configure-provider-compat.mjs')],
    verify: [verify('verify-model-catalog.mjs')] },
  { id: 'business-catalog', commands: [command('configure-business-catalog.mjs')],
    verify: [verify('verify-business-catalog.mjs'), verify('verify-provider-routing.mjs'), verify('verify-native-auto-routing.mjs')] },
  { id: 'mcp-http-auth', commands: [command('configure-mcp-http-auth.mjs')], verify: [verify('verify-mcp-http-auth.mjs')] },
  { id: 'ocr-source', commands: [command('configure-ocr.mjs')] },
  { id: 'storage-endpoints', commands: [command('configure-storage.mjs')] },
  { id: 'server-retrieval', commands: [command('configure-server-retrieval.mjs')] },
  { id: 'audit-timestamps', commands: [command('configure-audit-timestamps.mjs')] },
];
export const runtimeOverlays = [
  { id: 'local-ocr-runtime', commands: [command('configure-ocr-runtime.mjs')] },
];

