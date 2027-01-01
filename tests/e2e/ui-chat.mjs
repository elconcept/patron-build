import assert from "node:assert/strict";

export const model = process.env.E2E_LLM_MODEL || "gemini-3.1-flash-lite-preview";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function providerLabel(id) {
  if (id.startsWith("openrouter/")) return "openrouter";
  if (id.startsWith("claude")) return "anthropic";
  if (id.startsWith("gpt-")) return "openai";
  if (id.startsWith("gemini")) return "google";
  if (id.startsWith("ollama/")) return "ollama";
  return "unknown";
}

/**
 * Query postgres audit log for chat completion events.
 *
 * @param {(...args: string[]) => string} compose
 * @param {string} chatId
 * @param {string | null} [projectId]
 * @returns {string | null}
 */
function queryAudit(compose, chatId, projectId) {
  if (typeof compose !== "function" || !uuid.test(chatId) || (projectId && !uuid.test(projectId))) {
    return null;
  }
  assert.match(model, /^[A-Za-z0-9._:/-]+$/, "Unsafe model id");
  const provider = providerLabel(model);
  const scope = projectId ? "payload->>'case_id'='" + projectId + "'" : "payload->>'case_id' is null";
  const sql = "select " +
    "count(*) filter (where event_type='chat.message.user'), " +
    "count(*) filter (where event_type='chat.message.assistant' and payload->>'model'='" + model + "'), " +
    "count(*) filter (where event_type='llm_route' and payload->>'model'='" + model + "' " +
      "and payload->>'provider'='" + provider + "' and payload->>'decision'='allow' " +
      "and payload->>'outcome'='ok' and payload->>'stop_reason'='complete' and " + scope + "), " +
    "coalesce(max(payload->>'tool_calls') filter (where event_type='llm_route'), '{}') " +
    "from audit_log where chat_id='" + chatId + "'";
  try {
    const out = compose("exec", "-T", "db", "psql", "-XAt", "--set", "ON_ERROR_STOP=1", "-U", "postgres", "-c", sql);
    return typeof out === "string" ? out.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Poll postgres audit log until completion events settle.
 *
 * @param {(...args: string[]) => string} compose
 * @param {string} chatId
 * @param {string | null} [projectId]
 * @param {number} [timeoutMs]
 * @returns {Promise<{ userCount: number, asstCount: number, routeCount: number, tools: Record<string, number> } | null>}
 */
async function waitForAudit(compose, chatId, projectId, timeoutMs = 30000) {
  if (typeof compose !== "function") return null;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const row = queryAudit(compose, chatId, projectId);
    if (row) {
      const parts = row.split("|");
      if (parts.length >= 4) {
        const userCount = Number(parts[0]);
        const asstCount = Number(parts[1]);
        const routeCount = Number(parts[2]);
        if (userCount >= 1 && asstCount >= 1 && routeCount >= 1) {
          let tools = {};
          try {
            tools = JSON.parse(parts.slice(3).join("|") || "{}");
          } catch {}
          return { userCount, asstCount, routeCount, tools };
        }
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

/**
 * Main assistant chat E2E check (/assistant).
 */
async function runMainAssistantChat({ page, origin, shot, api, compose }) {
  const assistantUrl = `${origin}/assistant`;
  if (!page.url().includes("/assistant")) {
    await page.goto(assistantUrl);
  }
  await page.waitForLoadState("domcontentloaded");

  const textarea = page.locator("textarea").first();
  await textarea.waitFor({ state: "visible", timeout: 30000 });

  const prompt = "Ile wynosi suma 283 i 142? Podaj wynik cyframi, bez narzędzi i bez dodatkowych słów.";
  await textarea.fill(prompt);

  const sendBtn = page
    .locator('button[aria-label="Wyślij"], button[aria-label="Send"], button:has(svg.lucide-arrow-right)')
    .first();
  await sendBtn.waitFor({ state: "visible", timeout: 10000 });
  await sendBtn.click();

  await page.waitForURL(/\/assistant\/chat\/[a-f0-9-]+/, { timeout: 45000 });
  const match = page.url().match(/\/assistant\/chat\/([a-f0-9-]{36})/);
  assert.ok(match, "Expected URL to contain chat UUID");
  const chatId = match[1];

  const stopBtn = page
    .locator('button[aria-label="Zatrzymaj"], button[aria-label="Stop"], button:has(svg.lucide-square)')
    .first();
  if (await stopBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
    await stopBtn.waitFor({ state: "detached", timeout: 90000 }).catch(() => {});
  }
  await sendBtn.waitFor({ state: "visible", timeout: 90000 }).catch(() => {});

  const prose = page.locator(".prose").last();
  await prose.waitFor({ state: "visible", timeout: 90000 });

  await page.waitForFunction(
    () => {
      const el = document.querySelector(".prose:last-of-type");
      return el && /\b425\b/.test(el.textContent || "");
    },
    null,
    { timeout: 90000 },
  );

  const answerText = (await prose.textContent()) || "";
  assert.ok(/\b425\b/.test(answerText), `Main chat answer must contain 425, got: ${answerText.slice(0, 100)}`);

  if (typeof compose === "function") {
    const audit = await waitForAudit(compose, chatId, null);
    assert.ok(audit, "Audit log confirmation missing for main chat");
    assert.ok(audit.routeCount >= 1, `Expected at least 1 completed ${providerLabel(model)} llm_route event`);
    assert.equal(Object.keys(audit.tools).length, 0, "No tool calls expected in plain chat");
  }

  if (typeof api === "function") {
    const res = await api(`/chat/${chatId}`);
    assert.equal(res.status, 200, `Expected HTTP 200 from GET /chat/${chatId}`);
    const history = await res.json();
    assert.equal(history.chat?.id, chatId, "Chat ID mismatch in history API");
    assert.ok(Array.isArray(history.messages) && history.messages.length >= 2, "Chat history should have messages");
    assert.equal(history.messages[0].role, "user");
    assert.equal(history.messages[1].role, "assistant");
  }

  if (typeof shot === "function") {
    await shot("assistant-main");
  }

  return { chatId, text: answerText };
}

/**
 * Case assistant chat E2E check (/projects/:id/assistant/chat/:chatId).
 */
async function runCaseAssistantChat({ page, origin, item, document, shot, api, compose }) {
  const projectUrl = `${origin}/projects/${item.id}`;
  if (!page.url().includes(`/projects/${item.id}`)) {
    await page.goto(projectUrl);
  }
  await page.waitForLoadState("domcontentloaded");

  const cloudConsentCheckbox = page
    .locator("label")
    .filter({ hasText: /Model chmurowy|Cloud model/i })
    .locator('input[type="checkbox"]')
    .first();
  if (await cloudConsentCheckbox.isVisible({ timeout: 5000 }).catch(() => false)) {
    if (!(await cloudConsentCheckbox.isChecked())) {
      await cloudConsentCheckbox.check();
      await page.waitForTimeout(500);
    }
  }

  let chatId = null;
  const existingMatch = page.url().match(new RegExp(`/projects/${item.id}/assistant/chat/([a-f0-9-]{36})`));
  if (existingMatch) {
    chatId = existingMatch[1];
  } else {
    const chatBtn = page
      .locator("button")
      .filter({ hasText: /^(?:Chat|\+ Create New)$/i })
      .first();
    if (await chatBtn.isVisible({ timeout: 10000 }).catch(() => false)) {
      await chatBtn.click();
      await page
        .waitForURL(new RegExp(`/projects/${item.id}/assistant/chat/[a-f0-9-]+`), { timeout: 45000 })
        .catch(() => {});
    }
    const matchAfterClick = page.url().match(new RegExp(`/projects/${item.id}/assistant/chat/([a-f0-9-]{36})`));
    if (matchAfterClick) {
      chatId = matchAfterClick[1];
    } else {
      chatId = await page
        .evaluate(async (projectId) => {
          const res = await fetch("/backend/chat/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ project_id: projectId }),
          });
          if (res.ok) {
            const data = await res.json();
            return data.id;
          }
          return null;
        }, item.id)
        .catch(() => null);
      if (chatId) {
        await page.goto(`${origin}/projects/${item.id}/assistant/chat/${chatId}`);
        await page.waitForLoadState("domcontentloaded");
      }
    }
  }
  assert.ok(chatId, "Case chatId is required");

  const filename = document?.filename || "test.pdf";

  const docItem = page.locator('li, [role="listitem"]').filter({ hasText: filename }).first();
  if (await docItem.isVisible({ timeout: 15000 }).catch(() => false)) {
    await docItem.click();
    await page
      .locator('.truncate, [role="tab"]')
      .filter({ hasText: filename })
      .first()
      .waitFor({ state: "visible", timeout: 10000 })
      .catch(() => {});
  }

  const textarea = page.locator("textarea").first();
  await textarea.waitFor({ state: "visible", timeout: 30000 });

  const prompt =
    `Wywołaj read_document dla załącznika ${filename}${document?.id ? ` (doc_id: ${document.id})` : ""}. ` +
    `Odczytaj liczbę po słowie PATRON oraz kwotę miesięcznej wpłaty w złotych. Podaj obie liczby cyframi.`;
  await textarea.fill(prompt);

  const sendBtn = page
    .locator('button[aria-label="Wyślij"], button[aria-label="Send"], button:has(svg.lucide-arrow-right)')
    .first();
  await sendBtn.waitFor({ state: "visible", timeout: 10000 });
  await sendBtn.click();

  const stopBtn = page
    .locator('button[aria-label="Zatrzymaj"], button[aria-label="Stop"], button:has(svg.lucide-square)')
    .first();
  if (await stopBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
    await stopBtn.waitFor({ state: "detached", timeout: 120000 }).catch(() => {});
  }
  await sendBtn.waitFor({ state: "visible", timeout: 120000 }).catch(() => {});

  const prose = page.locator(".prose").last();
  await prose.waitFor({ state: "visible", timeout: 120000 });

  await page.waitForFunction(
    () => {
      const el = document.querySelector(".prose:last-of-type");
      const txt = el?.textContent || "";
      return /\b76\s?983\b/.test(txt) && /\b4\s?287\b/.test(txt);
    },
    null,
    { timeout: 120000 },
  );

  const answerText = (await prose.textContent()) || "";
  assert.ok(/\b76\s?983\b/.test(answerText), `Case answer must contain code 76983, got: ${answerText.slice(0, 200)}`);
  assert.ok(/\b4\s?287\b/.test(answerText), `Case answer must contain amount 4287, got: ${answerText.slice(0, 200)}`);

  const readIndicator = page
    .locator(".text-sm, span, div")
    .filter({ hasText: /Przeczytano|Read/ })
    .filter({ hasText: filename })
    .first();
  if (await readIndicator.count()) {
    await readIndicator.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  }

  if (typeof compose === "function") {
    const audit = await waitForAudit(compose, chatId, item.id);
    assert.ok(audit, "Audit log confirmation missing for case chat");
    assert.ok(audit.routeCount >= 1, `Expected at least 1 completed ${providerLabel(model)} llm_route event`);
    const hasDocTool =
      (audit.tools.read_document && audit.tools.read_document >= 1) ||
      (audit.tools.fetch_documents && audit.tools.fetch_documents >= 1);
    assert.ok(
      hasDocTool,
      `Expected read_document or fetch_documents in audit log, got: ${JSON.stringify(audit.tools)}`,
    );
  }

  if (typeof api === "function") {
    const res = await api(`/chat/${chatId}`);
    assert.equal(res.status, 200, `Expected HTTP 200 from GET /chat/${chatId}`);
    const history = await res.json();
    assert.equal(history.chat?.id, chatId, "Chat ID mismatch in history API");
    assert.equal(history.chat?.project_id, item.id, "Project ID mismatch in history API");
    assert.ok(Array.isArray(history.messages) && history.messages.length >= 2, "Chat history should have messages");
    assert.equal(history.messages[0].role, "user");
    assert.equal(history.messages[1].role, "assistant");
  }

  if (typeof shot === "function") {
    await shot("assistant-case");
  }

  return { chatId, text: answerText };
}

/**
 * Execute real E2E chat interaction with model in UI and verify audit log.
 *
 * @param {object} params
 * @param {import("playwright-core").Page} params.page
 * @param {string} params.origin
 * @param {{ id: string, name: string, number: string } | null} params.item
 * @param {{ id: string, filename?: string } | null} [params.document]
 * @param {(slug: string) => Promise<void>} params.shot
 * @param {(path: string, code?: number, body?: unknown) => Promise<Response>} [params.api]
 * @param {(...args: string[]) => string} [params.compose]
 * @returns {Promise<{ chatId: string, text: string }>}
 */
export async function runChat({ page, origin, item, document, shot, api, compose }) {
  if (!item) {
    return runMainAssistantChat({ page, origin, shot, api, compose });
  }
  return runCaseAssistantChat({ page, origin, item, document, shot, api, compose });
}
