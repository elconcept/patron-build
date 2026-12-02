// Compatibility gate before frontend dependencies are installed. The packaged
// component test renders the actual project page and AssistantMessage in jsdom.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) throw Error('Usage: verify-project-chat-errors.mjs UPSTREAM_DIR');
const source = fs.readFileSync(path.join(root, 'frontend/src/app/(pages)/projects/[id]/assistant/chat/[chatId]/page.tsx'), 'utf8');
const messages = [...source.matchAll(/<AssistantMessage\b[\s\S]*?\/>/g)].map(match => match[0]);
assert.equal(messages.length, 1, 'Expected one project chat AssistantMessage rendering boundary');
assert.match(messages[0], /isError=\{!!msg\.error\}/);
assert.match(messages[0], /errorMessage=\{msg\.error\}/);
console.log('Project chat preserves the backend error reason at its rendering boundary.');
