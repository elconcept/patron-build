// Run in the frontend via docker compose exec. Values arrive on stdin only.
const fs = require('node:fs');
const values = new Set(Object.values(JSON.parse(fs.readFileSync(0,'utf8'))));
const root = '/app/.next/static/chunks';
for (const name of fs.readdirSync(root,{recursive:true})) {
  if (!name.endsWith('.js')) continue;
  const source = fs.readFileSync(root + '/' + name,'utf8');
  for (const value of values) {
    if (source.includes(JSON.stringify(value))) values.delete(value);
  }
  if (!values.size) break;
}
if (values.size) process.exitCode = 1;
