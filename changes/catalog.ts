export type ModelGroup =
  | "OpenRouter"
  | "Anthropic"
  | "Google"
  | "OpenAI"
  | "Lokalny";

export interface CatalogModel {
  id: string;
  label: string;
  group: ModelGroup;
}

export interface ParsedModelsToml {
  models: CatalogModel[] | null;
  defaultChatModel?: CatalogModel;
}

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function fail(reason: string): never {
  throw new Error(`PATRON_MODELS: ${reason}`);
}

function isSafePart(part: string): boolean {
  return TOKEN.test(part) && !part.includes("..");
}

function hasValidTaggedModel(segment: string): boolean {
  const parts = segment.split(":");
  if (parts.length === 1) return isSafePart(parts[0]);
  if (parts.length === 2) return isSafePart(parts[0]) && isSafePart(parts[1]);
  return false;
}

function classify(id: string): ModelGroup {
  if (id.startsWith("openrouter/")) {
    const parts = id.slice("openrouter/".length).split("/");
    if (parts.length !== 2) fail("openrouter id must be vendor/model");
    if (!isSafePart(parts[0])) fail("invalid openrouter vendor");
    if (!hasValidTaggedModel(parts[1])) fail("invalid openrouter model");
    return "OpenRouter";
  }

  if (id.startsWith("ollama/")) {
    const parts = id.slice("ollama/".length).split("/");
    if (parts.length < 1 || parts.length > 2) {
      fail("ollama id must be [namespace/]model[:tag]");
    }
    if (parts.length === 2 && !isSafePart(parts[0])) {
      fail("invalid ollama namespace");
    }
    if (!hasValidTaggedModel(parts[parts.length - 1])) {
      fail("invalid ollama model");
    }
    return "Lokalny";
  }

  if (id.startsWith("claude-")) {
    if (!hasValidTaggedModel(id.slice("claude-".length))) {
      fail("invalid claude model id");
    }
    return "Anthropic";
  }

  if (id.startsWith("gemini-")) {
    if (!hasValidTaggedModel(id.slice("gemini-".length))) {
      fail("invalid gemini model id");
    }
    return "Google";
  }

  if (id.startsWith("gpt-")) {
    if (!hasValidTaggedModel(id.slice("gpt-".length))) {
      fail("invalid gpt model id");
    }
    return "OpenAI";
  }

  fail("unknown or ambiguous provider prefix");
}

export function parseCatalog(raw: string | undefined): CatalogModel[] | null {
  if (raw == null) return null;
  if (typeof raw !== "string") fail("must be a string");
  if (raw.trim() === "") return null;

  const result: CatalogModel[] = [];
  const seen = new Set<string>();

  for (const item of raw.split(",")) {
    const id = item.trim();
    if (id === "") fail("empty item");
    if (seen.has(id)) fail("duplicate model id");
    const group = classify(id);
    seen.add(id);
    result.push({ id, label: id, group });
  }

  return result;
}

// A chat fallback is a single explicit model, independent of list order.
export function parseChatDefault(raw: string | undefined): CatalogModel | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  try {
    const models = parseCatalog(raw);
    if (models?.length === 1) return models[0];
  } catch {
    // Invalid input is intentionally omitted from the diagnostic.
  }
  throw new Error("PATRON_DEFAULT_MODEL: expected a single supported model ID");
}

function stripTomlComment(line: string): string {
  let quote: string | null = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote === '"') {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        quote = null;
      }
    } else if (quote === "'") {
      if (ch === "'") quote = null;
    } else {
      if (ch === "#") return line.slice(0, i);
      if (ch === '"' || ch === "'") quote = ch;
    }
  }
  return line;
}

function unquoteTomlString(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  fail("invalid TOML string value");
}

// Minimal pure TOML parser for models.toml (comments with #, default_chat_model, models = [...]).
export function parseModelsToml(content: string): ParsedModelsToml {
  if (typeof content !== "string") fail("TOML must be a string");
  const stripped = content
    .split(/\r?\n/)
    .map(stripTomlComment)
    .join("\n")
    .trim();
  if (!stripped) return { models: null, defaultChatModel: undefined };

  let defaultRaw: string | undefined;
  let modelsRaw: string[] | null = null;

  const lines = stripped.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const eq = line.indexOf("=");
    if (eq <= 0) fail("invalid TOML syntax");
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();

    if (key === "default_chat_model") {
      if (defaultRaw !== undefined) fail("duplicate default_chat_model");
      defaultRaw = unquoteTomlString(val);
      continue;
    }

    if (key === "models") {
      if (modelsRaw !== null) fail("duplicate models key");
      if (!val.startsWith("[")) fail("models must be a TOML array");
      let buf = val;
      while (!buf.includes("]")) {
        i += 1;
        if (i >= lines.length) fail("unterminated models array");
        buf += "\n" + lines[i].trim();
      }
      const closeIdx = buf.indexOf("]");
      if (buf.slice(closeIdx + 1).trim() !== "") fail("unexpected trailing tokens after models array");
      const inner = buf.slice(1, closeIdx).trim();
      if (!inner) {
        modelsRaw = [];
      } else {
        const items: string[] = [];
        for (const part of inner.split(",")) {
          const item = part.trim();
          if (!item) continue;
          items.push(unquoteTomlString(item));
        }
        modelsRaw = items;
      }
      continue;
    }

    fail("unsupported key in models.toml");
  }

  return {
    models: modelsRaw && modelsRaw.length > 0 ? parseCatalog(modelsRaw.join(",")) : null,
    defaultChatModel: parseChatDefault(defaultRaw),
  };
}
