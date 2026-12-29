import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { waitForCapacity } from './web.mjs';

const expected = [
  'coc-dd','commercial-agreement','credit-agreement','ediscovery','supply-agreement',
  'spa','nda','commercial-lease','lpa','shareholder-agreement','employment-agreement',
].map(id => 'builtin-' + id);

// Extract data only. Unexpected TypeScript syntax must fail the test, never
// evaluate a module from the live submodule on the runner.
export function templates(source = readFileSync(
  'patron/frontend/src/app/components/workflows/builtinWorkflows.ts','utf8')) {
  const found = [];
  for (const block of source.split('\n    {\n        id: ').slice(1)) {
    if (!block.includes('type: "tabular"')) continue;
    const id = JSON.parse(block.split(',')[0]);
    const title = JSON.parse(block.match(/^        title: (".*"),$/m)[1]);
    const literal = block.split('columns_config: [')[1].split('\n        ],')[0];
    const columns = JSON.parse('[' + literal.replace(/^ +([a-z_]+):/gm,'"$1":')
      .replace(/,\s*}/g,'}').trim().replace(/,$/,'') + ']');
    assert.ok(columns.length && columns.every((c,i) => c.index === i && c.name && c.prompt?.trim()));
    found.push({id,title,columns});
  }
  assert.deepEqual(found.map(t => t.id),expected,'Review scope after template change');
  assert.equal(new Set(found.map(t => t.title)).size,found.length);
  return found;
}

export async function verifyTemplates(page, config, token) {
  const ui = loopback(config.FRONTEND_PORT || '3100');
  const services = loopback(config.SUPABASE_PORT || '8800');
  if (
    config.FRONTEND_URL !== ui ||
    config.NEXT_PUBLIC_SUPABASE_URL !== services ||
    config.NEXT_PUBLIC_API_BASE_URL !== services + '/backend'
  ) {
    throw new Error('Expected isolated test origins');
  }
  const api = accounts(config).api(token);
  const profile = await api('/user/profile');
  assert.equal(profile.status, 200, 'Browser access token rejected by /user/profile');
  // The signed-in identity was checked against GoTrue in createCase.
  // Patron /user/profile does not expose the email address.
  const customResponse = await api('/workflows?type=tabular');
  assert.equal(
    customResponse.status,
    200,
    'Failed to list custom tabular workflows via API',
  );
  const customTitles = Array.isArray(customResponse.data)
    ? customResponse.data
       .filter((workflow) => workflow && workflow.type === 'tabular')
       .map((workflow) => workflow.title)
    : [];
  assert.ok(
    Array.isArray(customResponse.data) && customTitles.every((title) => typeof title === 'string'),
    'Unexpected custom tabular workflow payload',
  );
  const cases = await api('/projects');
  assert.ok(cases.status === 200 && Array.isArray(cases.data));
  const catalog = templates();
  const expectedTitles = [...catalog.map(t => t.title), ...customTitles];

  let stage = 'opening tabular reviews page';
  try {
    const heading = page.getByRole('heading', {
      name: 'Przeglądy tabelaryczne',
      exact: true,
    });
    const plus = heading.locator(
      'xpath=following-sibling::div/button[last()]',
    );

    for (const template of catalog) {
      stage = `opening template selector for ${template.title}`;
      await waitForCapacity(config,token,cases.data.length+25);
      // Full load instead of client-side navigation: no router prefetch
      // state from the previous review page leaks into the next loop.
      await page.goto(ui + '/tabular-reviews');
      await heading.waitFor({ state: 'visible' });
      await plus.click();
      const modal = page
        .locator('div.fixed.inset-0')
        .filter({ hasText: 'Workflow Template' })
        .first();
      const toggle = modal.getByRole('button', {
        name: 'No template — start from scratch',
        exact: true,
      });
      // The toggle text settles only after the template list loaded.
      await toggle.waitFor({ state: 'visible' });
      await toggle.click();

      stage = `reading offered templates for ${template.title}`;
      const dropdown = modal.locator('div.absolute');
      await dropdown.waitFor({ state: 'visible' });
      const entries = await dropdown.locator('button').allTextContents();
      // First entry is "No template — start from scratch".
      const offered = entries.slice(1).map((text) => text.trim());
      assert.deepEqual(offered,expectedTitles,'Unexpected template menu');

      stage = `selecting template ${template.title} in UI`;
      await dropdown
        .getByRole('button', {
          name: template.title,
          exact: true,
        })
        .click();

      stage = `creating review from ${template.title} in UI`;
      const name = 'Próba szablonu ' + template.title;
      await modal.getByPlaceholder('Review name', { exact: true }).fill(name);
      const [created] = await Promise.all([
        page.waitForResponse((response) =>
          response.request().method() === 'POST' &&
            new URL(response.url()).pathname === '/backend/tabular-review',
        ),
        modal.getByRole('button', { name: 'Create', exact: true }).click(),
      ]);
      assert.equal(
        created.status(),
        201,
        `Create review returned ${created.status()} for ${template.title}`,
      );
      const review = await created.json();
      assert.match(
        review.id,
        /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,
        `Invalid review id for ${template.title}`,
      );
      stage = `arriving at review page for ${template.title}`;
      await page.waitForURL(ui + '/tabular-reviews/' + review.id);
      for (const column of template.columns) {
        await page.getByText(column.name, { exact: true }).first().waitFor({
          state: 'visible',
        });
      }

      stage = `re-reading ${template.title} via GET /tabular-review/:id`;
      const single = await api('/tabular-review/' + review.id);
      assert.equal(
        single.status,
        200,
        `Review GET returned ${single.status} for ${template.title}`,
      );
      assert.equal(
        single.data.review.id,
        review.id,
        `Review id mismatch in API response for ${template.title}`,
      );
      assert.ok(
        Array.isArray(single.data.cells),
        `Missing cells array for ${template.title}`,
      );
      assert.equal(single.data.cells.length,0);
      assert.equal(single.data.review.title,name);
      assert.deepEqual(single.data.review.columns_config,template.columns);
      console.log(
        `Verified tabular template ${template.title} (${template.columns.length} columns)`,
      );
    }
    console.log(
      `All ${catalog.length} tabular builtin templates verified through the frontend UI`,
    );
  } catch {
    throw new Error('Templates check failed while ' + stage);
  }
}
