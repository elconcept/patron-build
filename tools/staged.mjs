import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = process.argv[2] === '--stdin'
  ? readFileSync(0, 'utf8')
  : execFileSync('git', ['diff', '--cached', '--diff-filter=ACMRT', '--name-only', '-z'], { encoding: 'utf8' });
for (const name of files.split('\0').filter(Boolean)) {
  const part = name.split('/').at(-1);
  if ((/^\.env(?:$|\.)/i.test(part) && part !== '.env.example')
    || /\.(key|pem)$/i.test(part) || /(^|\/)(node_modules|\.work|\.superpowers)\//.test(name)) {
    throw new Error('Public repository: remove credentials or generated output from the index.');
  }
}
