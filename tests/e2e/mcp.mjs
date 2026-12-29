import { readFileSync } from 'node:fs';
import { connectors } from '../../tools/sources.mjs';
import reads from './reads.cjs';

const names = Object.keys(reads.operations);
const expected = [...connectors,'repertorium'].sort();
const actual = names.map(name => name.split('__')[0]).sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Review MCP test coverage');

export function checkReads(raw) {
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error('Malformed MCP report'); }
  // Match the exact single line emitted by the probe. JSON.parse alone would
  // silently accept a repeated field that changed a failure to success.
  const values = Object.fromEntries(names.map(name => [name,parsed?.[name] === true]));
  if (raw !== JSON.stringify(values) + '\n') throw new Error('Unexpected MCP report structure');
  const failed = names.filter(name => !values[name]);
  if (failed.length) throw new Error('MCP failed: ' + failed.join(', '));
  return [...names];
}

export function verifyMcp({pipe}) {
  const script = readFileSync(new URL('./reads.cjs',import.meta.url),'utf8');
  return checkReads(pipe(script,'exec','-T','backend','node','-','--report'));
}
