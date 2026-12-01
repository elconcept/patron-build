import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import { chatRouter } from "./chat";
import { projectChatRouter } from "./projectChat";

const files = [
    { document_id: "file-a", filename: "first.txt" },
    { document_id: "file-b", filename: "second.txt" },
];
const context = () => ({
    docIndex: { "doc-0": files[0], "doc-1": files[1] },
    docStore: {}, folderPaths: new Map(),
});
const stream = vi.fn((_params: { apiMessages: { role: string; content: string }[] }) => ({
    fullText: "Answer", events: [], mcpCitations: [],
}));

vi.mock("../lib/chatTools", async () => ({
    buildMessages: (await import("../lib/chat/messages")).buildMessages,
    buildDocContext: () => context(), buildProjectDocContext: () => context(),
    enrichWithPriorEvents: (messages: unknown[]) => messages,
    buildWorkflowStore: () => ({}), PROJECT_EXTRA_TOOLS: [],
    runLLMStream: (params: Parameters<typeof stream>[0]) => stream(params),
    extractAnnotations: () => [], incompleteAnnotations: () => [], groundingSummary: () => null,
}));
vi.mock("../lib/supabase", () => ({ createServerSupabase: () => ({
    from: () => ({ insert: () => ({ select: () => ({ single: () => ({ data: { id: "chat", title: "Test" } }) }) }) }),
}) }));
vi.mock("../lib/access", () => ({ checkProjectAccess: () => ({ ok: true }) }));
vi.mock("../lib/audit", () => ({ appendAuditEvent: vi.fn() }));
vi.mock("../lib/userSettings", () => ({ getUserApiKeys: () => ({}) }));
vi.mock("../middleware/auth", () => ({
    requireAuth: (_req: express.Request, res: express.Response, next: express.NextFunction) => {
        res.locals.userId = "user";
        next();
    },
}));

it("passes tool handles in the user attachment text from both chat routes", async () => {
    const app = express();
    app.use(express.json());
    app.use("/chat", chatRouter);
    app.use("/projects/:projectId/chat", projectChatRouter);
    const server = app.listen(0, "127.0.0.1");
    try {
        await once(server, "listening");
        const { port } = server.address() as AddressInfo;
        for (const route of ["/chat", "/projects/project/chat"]) {
            stream.mockClear();
            const response = await fetch(`http://127.0.0.1:${port}${route}`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: [{ role: "user", content: "Compare", files: [...files].reverse() }] }),
            });
            expect(response.status).toBe(200);
            expect(await response.text()).not.toContain('"type":"error"');
            expect(stream).toHaveBeenCalledTimes(1);
            const user = stream.mock.calls[0][0].apiMessages.find(m => m.role === "user");
            // The system prompt already lists slugs even when the route drops docIndex.
            expect.soft(user?.content, route).toContain("- doc-1: second.txt\n- doc-0: first.txt");
        }
    } finally {
        await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    }
});
