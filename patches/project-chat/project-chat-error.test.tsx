import { Suspense } from "react";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProjectAssistantChatPage from "@/app/(pages)/projects/[id]/assistant/chat/[chatId]/page";
import { t } from "@/i18n";

const state = vi.hoisted(() => ({
    messages: [] as { role: "assistant"; content: string; error: string; events: [] }[],
    noop: () => undefined,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.noop, replace: state.noop }) }));
vi.mock("@/app/hooks/useAssistantChat", () => ({ useAssistantChat: () => ({ messages: state.messages, isResponseLoading: false, handleChat: state.noop, setMessages: state.noop, cancel: state.noop }) }));
vi.mock("@/app/contexts/ChatHistoryContext", () => ({ useChatHistoryContext: () => ({ setCurrentChatId: state.noop, newChatMessages: null, setNewChatMessages: state.noop, chats: [], saveChat: state.noop }) }));
vi.mock("@/app/contexts/SidebarContext", () => ({ useSidebar: () => ({ setSidebarOpen: state.noop }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "test-user" } }) }));
vi.mock("@/contexts/UserProfileContext", () => ({ useUserProfile: () => ({ profile: { displayName: "Test" } }) }));
vi.mock("@/app/lib/patronApi", () => ({
    getProject: async () => ({ id: "test-project", name: "Synthetic project", documents: [], folders: [], is_owner: true }),
    getChat: async () => ({ chat: { title: "Synthetic chat", user_id: "test-user" }, messages: [] }),
    deleteChat: state.noop, deleteDocument: state.noop, uploadProjectDocument: state.noop,
    createProjectFolder: state.noop, renameProjectFolder: state.noop, deleteProjectFolder: state.noop,
    moveDocumentToFolder: state.noop, moveSubfolderToFolder: state.noop,
}));
vi.mock("@/app/components/assistant/ChatInput", () => ({ ChatInput: () => null }));
vi.mock("@/app/components/projects/ProjectExplorer", () => ({ ProjectExplorer: () => null }));
vi.mock("@/app/components/shared/DocView", () => ({ DocView: () => null }));
vi.mock("@/app/components/shared/DocxView", () => ({ DocxView: () => null }));
vi.mock("@/app/components/shared/OwnerOnlyModal", () => ({ OwnerOnlyModal: () => null }));
vi.mock("@/app/components/assistant/DraftRefinePanel", () => ({ DraftRefinePanel: () => null }));
vi.mock("@/app/components/assistant/EditCard", () => ({ EditCard: () => null, applyOptimisticResolution: state.noop }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

beforeEach(() => {
    window.HTMLElement.prototype.scrollTo = state.noop;
    window.HTMLElement.prototype.scrollIntoView = state.noop;
});

describe("project document-viewer chat errors", () => {
    it.each([
        "Ta sprawa jest oznaczona jako objeta tajemnica zawodowa. Wybierz model lokalny albo zmien ustawienia sprawy.",
        "Dostawca modelu jest chwilowo niedostepny.",
    ])("shows the supplied backend reason instead of a generic error: %s", async error => {
        state.messages = [{ role: "assistant", content: "", error, events: [] }];
        const params = Promise.resolve({ id: "test-project", chatId: "test-chat" });
        await act(async () => {
            render(<Suspense fallback={<div>Loading</div>}><ProjectAssistantChatPage params={params} /></Suspense>);
        });
        expect(screen.queryByText(t("chat.sorryError"))).toBeNull();
        expect(await screen.findByText(error)).toBeTruthy();
    });
});
