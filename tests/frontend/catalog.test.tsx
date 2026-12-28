import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { UserProfileProvider, useUserProfile } from '@/contexts/UserProfileContext';
import { useSelectedModel } from '@/app/hooks/useSelectedModel';
import { ModelToggle, useModelOptions } from '@/app/components/assistant/ModelToggle';

const auth = vi.hoisted(() => ({user: {id:'sample'}, isAuthenticated:true}));
const profile = vi.hoisted(() => ({modelCatalog:'gpt-one,gemini-two', defaultChatModel:'gemini-two', apiKeyStatus:{gemini:true,openai:true}}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth:() => auth }));
vi.mock('@/app/lib/patronApi', () => ({ getUserProfile:async () => ({...profile}) }));

function Chat() {
  const { profile, reloadProfile } = useUserProfile();
  const [selected, setSelected] = useSelectedModel();
  const options = useModelOptions();
  return <>
    <ModelToggle value={selected} onChange={setSelected} apiKeys={profile?.apiKeys} />
    <output>{options.map(m => m.id).join(',')}</output>
    <button onClick={reloadProfile}>Reload</button>
    <button onClick={() => setSelected('gpt-one')}>Use GPT</button>
  </>;
}

test('profile arrival and reload update the chat without overriding a saved choice', async () => {
  render(<UserProfileProvider><Chat/></UserProfileProvider>);
  await screen.findByText('gemini-two');
  expect(screen.getByRole('status').textContent).toContain('gpt-one,gemini-two');
  await act(async () => { fireEvent.click(screen.getByText('Use GPT')); });
  expect(window.localStorage.getItem('patron.selectedModel')).toBe('gpt-one');
  profile.defaultChatModel = 'ollama/local:7b';
  profile.modelCatalog = 'gpt-one,ollama/local:7b';
  await act(async () => { fireEvent.click(screen.getByText('Reload')); });
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('gpt-one,ollama/local:7b'));
  expect(screen.getByText('gpt-one')).toBeTruthy();
  window.localStorage.clear();
  profile.modelCatalog = 'ollama/other:7b';
  await act(async () => { fireEvent.click(screen.getByText('Reload')); });
  await screen.findByText('ollama/local:7b');
});
