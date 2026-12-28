const ENTRY_FIELDS = ['name', 'transport', 'command', 'args', 'enabled'];

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isBareName(name) {
  return typeof name === 'string'
    && name.length > 0
    && !name.includes('/')
    && !name.includes('\\')
    && name !== '.'
    && name !== '..';
}

export function validateManifest(items, names) {
  if (!Array.isArray(names) || names.length === 0) {
    throw new TypeError('names must be a nonempty string array');
  }
  const expected = new Set();
  for (const name of names) {
    if (!isBareName(name)) throw new TypeError(`Invalid connector name: ${String(name)}`);
    if (expected.has(name)) throw new Error(`Duplicate expected connector name: ${name}`);
    expected.add(name);
  }

  if (!Array.isArray(items)) throw new TypeError('manifest must be an array');

  const seen = new Set();
  for (const item of items) {
    if (!isPlainObject(item)) throw new TypeError('manifest entry must be an object');

    const keys = Object.keys(item);
    if (keys.length !== ENTRY_FIELDS.length || !ENTRY_FIELDS.every((field) => Object.hasOwn(item, field))) {
      throw new Error(`Manifest entry has unexpected or missing fields: ${keys.join(', ') || '(none)'}`);
    }
    if (typeof item.name !== 'string' || !expected.has(item.name)) {
      throw new Error(`Manifest entry has unexpected name: ${String(item.name)}`);
    }
    if (seen.has(item.name)) throw new Error(`Duplicate manifest entry: ${item.name}`);
    if (item.transport !== 'stdio') throw new Error(`Invalid transport for ${item.name}: ${String(item.transport)}`);
    if (item.command !== 'node') throw new Error(`Invalid command for ${item.name}: ${String(item.command)}`);
    if (item.enabled !== true) throw new Error(`Connector ${item.name} must be enabled`);
    const expectedArg = `/app/mcp-bundled/${item.name}/dist/index.js`;
    if (!Array.isArray(item.args) || item.args.length !== 1 || item.args[0] !== expectedArg) {
      throw new Error(`Invalid args for ${item.name}: expected [${JSON.stringify(expectedArg)}]`);
    }
    seen.add(item.name);
  }

  for (const name of expected) {
    if (!seen.has(name)) throw new Error(`Missing manifest entry: ${name}`);
  }

  return true;
}
