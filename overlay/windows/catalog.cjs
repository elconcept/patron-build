'use strict';
// Shared by source-time and installed-resource overlays. These are native
// gateway channels, never a hand-maintained list of eligible provider models.
const choices = [
  { id: 'openrouter/auto/subscription', label: 'Automatyczny (abonamenty)', group: 'OpenRouter' },
  { id: 'auto/gpt', label: 'GPT', group: 'OpenAI' },
  { id: 'auto/claude-sonnet', label: 'Claude Sonnet', group: 'Anthropic' },
  { id: 'auto/gemini', label: 'Gemini', group: 'Google' },
  { id: 'openrouter/auto/best-free', label: 'OpenLLM', group: 'OpenRouter' },
];
const main = 'openrouter/auto/subscription';
const auxiliary = 'openrouter/auto/best-free';
const routes = { openai: 'auto/gpt', claude: 'auto/claude-sonnet', gemini: 'auto/gemini' };
const retired = {
  openai: ['gpt-business', 'gpt-smart', 'gpt-5.5', 'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6-astra', 'gpt-6-sol', 'gpt-6-luna',
    ...['gpt-6.2-astra', 'gpt-6-astra'].flatMap(id => ['low', 'medium', 'high', 'xhigh'].map(effort => id + '-' + effort))],
  claude: ['claude-fable-5-1', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-4-8', 'claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
  gemini: ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon', 'gemini-3.1-pro-preview', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview'],
  openrouter: ['patron-free-llm', 'anthropic/claude-opus-5.5', 'anthropic/claude-sonnet-5.5', 'google/gemini-3-flash-preview', 'qwen/qwen3.6-flash', 'mistralai/mistral-medium-3-5', 'anthropic/claude-opus-4.8', 'anthropic/claude-sonnet-4.6'].map(id => 'openrouter/' + id),
};
const aliases = { ...Object.fromEntries(Object.entries(retired).flatMap(([provider, ids]) => ids.map(id => [id, routes[provider] || auxiliary]))), 'openrouter/auto/thrifty': main };
module.exports = { choices, main, auxiliary, routes, aliases };
