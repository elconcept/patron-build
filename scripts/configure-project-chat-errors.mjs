import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
if (!root) throw Error('Usage: configure-project-chat-errors.mjs UPSTREAM_DIR');
const relative = 'frontend/src/app/(pages)/projects/[id]/assistant/chat/[chatId]/page.tsx';
const file = path.join(root, relative);
const source = fs.readFileSync(file, 'utf8');
const before = '                                            isError={!!msg.error}\n                                            annotations={msg.annotations}';
const after = '                                            isError={!!msg.error}\n                                            errorMessage={msg.error}\n                                            annotations={msg.annotations}';
if (!source.includes(after)) {
  if (source.split(before).length !== 2) throw Error('Project chat error rendering changed upstream');
  fs.writeFileSync(file, source.replace(before, after));
}
const test = fileURLToPath(new URL('../patches/project-chat/project-chat-error.test.tsx', import.meta.url));
fs.copyFileSync(test, path.join(root, 'frontend/src/app/components/assistant/project-chat-error.test.tsx'));
console.log('Forwarded the existing project chat error reason to its message renderer.');
