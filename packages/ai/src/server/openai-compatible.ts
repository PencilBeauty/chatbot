import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import type { IntegrationOpenaiCompatibleModel } from "@chatbotx.io/database/types"
import { secretTextAuthSchema } from "@chatbotx.io/sdk"

class InvalidOpenaiCompatibleAuthError extends Error {
  constructor() {
    super("OpenAI-compatible provider auth config is invalid.")
    this.name = "InvalidOpenaiCompatibleAuthError"
  }
}

export function stripAssistantReasoning(
  body: Record<string, unknown>,
): Record<string, unknown> {
  if (!Array.isArray(body.messages)) {
    return body
  }
  return {
    ...body,
    messages: body.messages.map((message: unknown) => {
      if (
        message === null ||
        typeof message !== "object" ||
        !("reasoning_content" in message)
      ) {
        return message
      }
      const { reasoning_content: _reasoning, ...rest } = message as Record<
        string,
        unknown
      >
      return rest
    }),
  }
}

export function createOpenaiCompatibleModelInstance(props: {
  integration: IntegrationOpenaiCompatibleModel
  modelId: string
}) {
  const { integration, modelId } = props
  const authParsed = secretTextAuthSchema.safeParse(integration.auth)
  if (integration.auth !== null && !authParsed.success) {
    throw new InvalidOpenaiCompatibleAuthError()
  }
  const apiKey = authParsed.success ? authParsed.data.secretText : undefined
  const transformRequestBody = (body: Record<string, unknown>) => {
    const withoutReasoning = stripAssistantReasoning(body)
    if (integration.preset !== "nearai") {
      return withoutReasoning
    }
    const { reasoning_effort, ...rest } = withoutReasoning
    return rest
  }

  const provider = createOpenAICompatible({
    name: integration.preset || "openai-compatible",
    baseURL: integration.baseURL,
    apiKey,
    transformRequestBody,
  })

  return provider(modelId)
}
