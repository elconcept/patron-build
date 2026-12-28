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
