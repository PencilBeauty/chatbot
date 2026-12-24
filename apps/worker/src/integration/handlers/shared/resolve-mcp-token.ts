import { resolveBotFieldVariableText } from "@chatbotx.io/variables"

/**
 * Keeps MCP credentials workspace-scoped. Contact variables deliberately do
 * not participate in credential resolution.
 */
export const createMcpTokenResolver =
  (workspaceId: string) => async (token: string) => {
    const resolution = await resolveBotFieldVariableText({
      text: token,
      workspaceId,
    })
    return resolution.status === "resolved"
      ? { status: "resolved" as const, token: resolution.value }
      : { reason: resolution.reason, status: "unresolved" as const }
  }

// Tells MCP servers which conversation a tool call belongs to, so a server can
// link its own side effects (a staff alert, a log line) back to the chat.
export const mcpConversationHeaders = (conversation: {
  id: string
  contactId: string
  workspaceId: string
}): Record<string, string> => ({
  "X-ChatbotX-Conversation-Id": conversation.id,
  "X-ChatbotX-Contact-Id": conversation.contactId,
  "X-ChatbotX-Workspace-Id": conversation.workspaceId,
})
