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

async function checkCloudMenu() {
  const trigger = await screen.findByRole('button', {name:'gemini-two'});
  expect(screen.getByRole('status').textContent).toBe('gpt-one,gemini-two');
  fireEvent.keyDown(trigger, {key:'Enter'});
  const menu = await screen.findByRole('menu');
  expect(menu.textContent).toContain('gpt-one');
  expect(menu.textContent).not.toContain('Bielik');
  expect(menu.textContent).not.toContain('Lokalny');
  expect(screen.getAllByRole('separator')).toHaveLength(1);
  fireEvent.keyDown(menu, {key:'Escape'});
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
}

test('profile arrival and reload update the chat without overriding a saved choice', async () => {
  render(<UserProfileProvider><Chat/></UserProfileProvider>);
  await checkCloudMenu();
  await act(async () => { fireEvent.click(screen.getByText('Use GPT')); });
  expect(window.localStorage.getItem('patron.selectedModel')).toBe('gpt-one');
  profile.defaultChatModel = 'ollama/local:7b';
  profile.modelCatalog = 'gpt-one,ollama/local:7b';
  await act(async () => { fireEvent.click(screen.getByText('Reload')); });
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('gpt-one,ollama/local:7b'));
  fireEvent.keyDown(screen.getByRole('button', {name:'gpt-one'}), {key:'Enter'});
  const mixed = await screen.findByRole('menu');
  expect(mixed.textContent).toContain('Bielik');
  expect(mixed.textContent).toContain('ollama/local:7b');
  expect(screen.getAllByRole('separator')).toHaveLength(1);
  fireEvent.keyDown(mixed, {key:'Escape'});
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  window.localStorage.clear();
  profile.modelCatalog = 'ollama/other:7b';
  await act(async () => { fireEvent.click(screen.getByText('Reload')); });
  await screen.findByText('ollama/local:7b');
  profile.modelCatalog = 'gpt-one,gemini-two';
  profile.defaultChatModel = 'gemini-two';
  await act(async () => { fireEvent.click(screen.getByText('Reload')); });
  await checkCloudMenu();
});
