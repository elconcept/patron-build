import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { applyUiI18nPl } from '../changes/ui-i18n-pl.mjs';
import { hideMcpWarningBanner } from '../changes/hide-mcp-warning-banner.mjs';
import { applyCloudConsentUi } from '../changes/cloud-consent-ui.mjs';

function checkoutPatron(t) {
  const dir = mkdtempSync(join(tmpdir(), 'patron-ui-overrides-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sha = JSON.parse(readFileSync('sources.lock.json', 'utf8')).patron;
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'core.hooksPath=/dev/null', ...args], { stdio: 'pipe' });
  git('init', '-q');
  git('fetch', '-q', '--depth=1', '--no-tags', resolve('patron'), sha);
  git('checkout', '-q', '--detach', sha);
  return dir;
}

test('ui-i18n-pl translates every approved English literal, is idempotent non-strict, and rejects strict drift', t => {
  const dir = checkoutPatron(t);
  const first = applyUiI18nPl(dir, { strict: true });
  assert.equal(first.applied, 18);
  assert.equal(first.skipped, 0);

  const projectPage = readFileSync(join(dir, 'frontend/src/app/components/projects/ProjectPage.tsx'), 'utf8');
  assert.ok(projectPage.includes('Dodaj podfolder'));
  assert.ok(projectPage.includes('Dodaj dokumenty'));
  assert.ok(!projectPage.includes('Add Subfolder'));
  assert.ok(!projectPage.includes('Add Documents'));

  const parts = readFileSync(join(dir, 'frontend/src/app/components/projects/ProjectPageParts.tsx'), 'utf8');
  assert.ok(parts.includes('Przegląd tabelaryczny'));
  assert.ok(parts.includes('"Przeglądy tabelaryczne"'));
  assert.ok(!parts.includes('Tabular Review'));

  const view = readFileSync(join(dir, 'frontend/src/app/components/tabular/TabularReviewView.tsx'), 'utf8');
  assert.ok(view.includes('Asystent w przeglądzie tabelarycznym'));
  assert.ok(view.includes('Dodaj dokumenty'));
  assert.ok(!view.includes('Add Documents'));
  assert.ok(!view.includes('Tabular Reviews'));

  // Non-strict re-run gracefully skips already-translated entries (simulating upstream fix).
  const second = applyUiI18nPl(dir, { strict: false });
  assert.equal(second.applied, 0);
  assert.ok(second.skipped > 0);

  // Strict re-run catches drift.
  assert.throws(() => applyUiI18nPl(dir, { strict: true }), /expected .* occurrence/);
});

test('hide-mcp-warning-banner unmounts only <McpSecurityBanner /> in layout.tsx without touching PerimeterBar', t => {
  const dir = checkoutPatron(t);
  const res = hideMcpWarningBanner(dir, { strict: true });
  assert.deepEqual(res, { applied: 1, skipped: 0 });

  const layout = readFileSync(join(dir, 'frontend/src/app/(pages)/layout.tsx'), 'utf8');
  assert.ok(!layout.includes('<McpSecurityBanner'));
  assert.ok(!layout.includes('mcp-security-banner'));
  assert.ok(layout.includes('<PerimeterBar />'));
  assert.ok(layout.includes('<EgressConfigBanner />'));

  // Non-strict re-run is idempotent; strict re-run throws.
  assert.deepEqual(hideMcpWarningBanner(dir, { strict: false }), { applied: 0, skipped: 1 });
  assert.throws(() => hideMcpWarningBanner(dir, { strict: true }), /anchor not found/);
});

test('cloud-consent-ui binds ProjectPage checkbox to global privileged_cloud flag and preserves per-case fallback', t => {
  const dir = checkoutPatron(t);
  const res = applyCloudConsentUi(dir, { strict: true });
  assert.deepEqual(res, { applied: 4, skipped: 0 });

  const page = readFileSync(join(dir, 'frontend/src/app/components/projects/ProjectPage.tsx'), 'utf8');
  assert.ok(page.includes('import { useEgressConfig } from "@/hooks/useEgressConfig";'));
  assert.ok(page.includes('const globalPrivilegedCloudAllowed = egressConfig?.privileged_cloud.allowed === true;'));
  assert.ok(page.includes('checked={globalPrivilegedCloudAllowed || !!project.cloud_consent}'));
  assert.ok(page.includes('disabled={globalPrivilegedCloudAllowed}'));
  assert.ok(page.includes('data-testid="project-cloud-consent"'));

  // Idempotent non-strict; strict rejects second run.
  assert.deepEqual(applyCloudConsentUi(dir, { strict: false }), { applied: 0, skipped: 4 });
  assert.throws(() => applyCloudConsentUi(dir, { strict: true }), /already applied|anchor not found/);
});
