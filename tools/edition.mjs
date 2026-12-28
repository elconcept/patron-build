import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readSources } from './sources.mjs';
import { recipe } from './guard.mjs';
import { publicConfig } from './public-config.mjs';

// One identity for the two images. Public Next values are also build inputs.
export function edition(sources, build, env) {
  const inputs = JSON.stringify([sources, build, publicConfig(env)]);
  return 'sha-' + createHash('sha256').update(inputs).digest('hex').slice(0,24);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(edition(readSources(), recipe(), process.env));
}
