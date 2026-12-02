// Shared logical choices. Credential family and wire protocol are independent;
// the gateway selects the actual model dynamically within the approved scope.
const defaultModel = 'auto/subscription';
const helperModel = 'auto/best-free';
const models = [
  { id: defaultModel, label: 'Automatyczny (abonamenty)', provider: 'openrouter', transport: 'chat-completions', group: 'Automatyczny', picker: true },
  { id: 'auto/gpt', label: 'GPT', provider: 'openai', transport: 'responses', group: 'OpenAI', picker: true },
  { id: 'auto/claude-sonnet', label: 'Claude', provider: 'claude', transport: 'messages', group: 'Anthropic', picker: true },
  { id: 'auto/gemini', label: 'Gemini', provider: 'gemini', transport: 'responses', group: 'Google', picker: true },
  { id: helperModel, label: 'OpenLLM', provider: 'openrouter', transport: 'chat-completions', group: 'OpenLLM', picker: true },
];
const retired = {
  [defaultModel]: ['auto', 'auto/thrifty', 'openrouter/auto', 'openrouter/auto/thrifty', 'openrouter/auto/subscription'],
  'auto/gpt': ['patron-gpt', 'patron-gpt-deep', 'gpt-business', 'gpt-smart', 'gpt-6.2-astra', 'gpt-6-astra',
    'gpt-6.2-sol', 'gpt-6-luna', 'gpt-5.5', 'gpt-5.4-mini', 'gpt-5.4-nano'],
  'auto/claude-sonnet': ['patron-claude', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5',
    'claude-opus-4-8', 'claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5',
    'openrouter/anthropic/claude-opus-4.8', 'openrouter/anthropic/claude-sonnet-4.6',
    'openrouter/anthropic/claude-opus-5.5', 'openrouter/anthropic/claude-sonnet-5.5'],
  'auto/gemini': ['patron-gemini', 'gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon',
    'gemini-3.1-pro-preview', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview', 'openrouter/google/gemini-3-flash-preview'],
  [helperModel]: ['patron-helper', 'openrouter/auto/best-free', 'openrouter/patron-free-llm', 'patron-free-llm', 'llm-free', 'llm-tools', 'patron-openrouter',
    'openrouter/qwen/qwen3.6-flash', 'openrouter/mistralai/mistral-medium-3-5'],
};
for (const base of ['gpt-6.2-astra', 'gpt-6-astra']) {
  for (const effort of ['low', 'medium', 'high', 'xhigh']) retired['auto/gpt'].push(`${base}-${effort}`);
}
const aliases = Object.fromEntries(Object.entries(retired).flatMap(([current, ids]) => ids.map(id => [id, current])));
module.exports = { models, aliases, defaultModel, helperModel };
