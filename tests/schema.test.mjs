import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { prepare, verifyChanges } from '../tools/guard.mjs';

const file = 'backend/schema.sql';
const read = path => readFileSync(path, 'utf8');
const skills = read('patron/backend/migrations/011_installed_skills.sql').split('-- UP')[1].split('-- DOWN')[0].trim();
const original = read('patron/' + file);

function candidate(t) {
  const dir = mkdtempSync(join(tmpdir(), 'patron-schema-test-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const copy = join(dir, 'copy');
  prepare(copy);
  return copy;
}

test('the fresh schema preserves the table, three indexes, client revokes and RLS byte for byte', t => {
  const sql = read(join(candidate(t), file));
  const section = original.match(/-- -+\n-- Mutation approval cards[\s\S]*?on public\.mutation_approvals\(document_id\);\n\n/)[0];
  assert.ok(sql.includes(section));
  assert.equal((section.match(/create index if not exists/g) ?? []).length, 3);
  assert.ok(sql.indexOf(section) > sql.indexOf('create table if not exists public.chats ('));
  assert.ok(sql.includes(skills));
  const grants = sql.indexOf('\n-- Server access for a new Supabase database.');
  assert.ok(grants > 0);
  const rest = sql.slice(0, grants).replace(section, '').replace('\n' + skills + '\n', '')
    .replace("'openai', 'openrouter'", "'openai'");
  assert.equal(rest, original.replace(section, ''));
});

test('the server gets only named application operations and append-only audit access', t => {
  const sql = read(join(candidate(t), file));
  const tail = sql.split('-- Server access for a new Supabase database. Audit rows are append-only.\n')[1];
  const grants = tail.split('-- PG-INDEX')[0].trim().split(';').filter(Boolean).map(s => s.trim().replace(/\s+/g,' '));
  const objects = names => names.split(' ').map(name => 'public.' + name).join(', ');
  assert.deepEqual(grants, [
    'grant select, insert, update on public.user_profiles to service_role',
    'grant select, insert, delete on public.chat_messages, public.tabular_review_chat_messages to service_role',
    'grant select, insert, update, delete on ' + objects(
      'user_api_keys projects project_subfolders documents document_versions document_edits ' +
      'mutation_approvals chats workflows hidden_workflows workflow_shares tabular_reviews ' +
      'tabular_cells tabular_review_chats installed_skills') + ' to service_role',
    'grant select, insert on public.audit_log, public.audit_merkle_roots to service_role',
    'grant usage on sequence public.audit_log_id_seq, public.audit_merkle_roots_id_seq to service_role',
  ]);
});

test('verifyChanges rejects an extra GRANT in the temporary copy', t => {
  const copy = candidate(t);
  appendFileSync(join(copy, file), '\ngrant select on public.chats to anon;\n');
  execFileSync('git', ['-C', copy, 'add', '--', file]);
  assert.throws(() => verifyChanges(copy), /schema\.sql|Unexpected/);
});
