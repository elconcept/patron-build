import assert from 'node:assert/strict';

export async function verifyCase(api, { id, name, number }) {
  const single = await api('/projects/' + id);
  assert.equal(single.status, 200);
  assert.ok(typeof single.data === 'object' && single.data !== null);
  assert.ok(single.data.id === id);
  assert.ok(single.data.name === name);
  assert.ok(single.data.cm_number === number);

  const list = await api('/projects');
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.data));
  const rows = list.data.filter(item => item.id === id);
  assert.equal(rows.length,1);
  assert.ok(rows[0].name === name && rows[0].cm_number === number && rows[0].is_owner);
  assert.ok(single.data.is_owner && Array.isArray(single.data.documents));
}
