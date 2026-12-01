// Consumed by the Windows overlay and the Docker source overlay. IDs are sent
// verbatim; provider identifies the wire protocol/key, not the serving model.
const defaultModel = 'patron-gpt';
const helperModel = 'patron-helper';
const models = [
  { id: defaultModel, label: 'GPT-6.2 Astra', provider: 'openai', group: 'OpenAI', picker: true },
  { id: 'patron-gpt-deep', label: 'GPT-6.2 Astra - analiza pogłębiona', provider: 'openai', group: 'OpenAI', picker: true },
  { id: 'patron-gemini', label: 'Gemini 4', provider: 'gemini', group: 'Google', picker: true },
  { id: 'patron-claude', label: 'Claude', provider: 'claude', group: 'Anthropic', picker: true },
  { id: 'auto/thrifty', label: 'Auto (oszczędny)', provider: 'openai', group: 'OpenAI', picker: true },
  { id: helperModel, label: 'Model pomocniczy', provider: 'openai', group: 'OpenAI', picker: false },
];

const retired = {
  [defaultModel]: ['gpt-business', 'gpt-smart', 'gpt-6.2-astra', 'gpt-6-astra', 'gpt-6.2-sol',
    'gpt-6-luna', 'gpt-5.5', 'gpt-5.4-mini', 'gpt-5.4-nano'],
  'patron-gpt-deep': [],
  'patron-claude': ['claude-fable-5-1', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5',
    'claude-opus-4-8', 'claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
  'patron-gemini': ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon',
    'gemini-3.1-pro-preview', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview'],
  [helperModel]: ['openrouter/patron-free-llm', 'patron-free-llm', 'llm-free', 'llm-tools', 'patron-openrouter',
    'openrouter/anthropic/claude-opus-4.8', 'openrouter/anthropic/claude-sonnet-4.6',
    'openrouter/anthropic/claude-opus-5.5', 'openrouter/anthropic/claude-sonnet-5.5',
    'openrouter/google/gemini-3-flash-preview', 'openrouter/qwen/qwen3.6-flash', 'openrouter/mistralai/mistral-medium-3-5'],
};
for (const base of ['gpt-6.2-astra', 'gpt-6-astra']) {
  for (const effort of ['low', 'medium', 'high', 'xhigh']) {
    retired[effort.endsWith('high') ? 'patron-gpt-deep' : defaultModel].push(`${base}-${effort}`);
  }
}
const aliases = Object.fromEntries(Object.entries(retired).flatMap(([current, ids]) => ids.map(id => [id, current])));
module.exports = { models, aliases, defaultModel, helperModel };
