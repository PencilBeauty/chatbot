// @vitest-environment node

import { describe, expect, test, vi } from "vitest"

vi.mock("@chatbotx.io/ai", () => ({
  aiChatProviders: [
    { defaultModel: "gpt-default", modelOptions: [], provider: "openai" },
    { defaultModel: "g-default", modelOptions: [], provider: "gemini" },
  ],
}))
vi.mock("@/features/integration-openai-compatible/model-options", () => ({
  buildOpenaiCompatibleIntegrationOptions: ({
    integrations,
  }: {
    integrations: { id: string; name: string }[]
  }) => integrations.map((entry) => ({ label: entry.name, value: entry.id })),
}))

const { buildAiIntegrationOptions, defaultAiChoice } = await import(
  "../src/features/social-posts-ai/integration-options"
)

const openai = { label: "OpenAI", provider: "openai" }
const gemini = { label: "Gemini", provider: "gemini" }

describe("defaultAiChoice", () => {
  test("picks the only integration with its default model", () => {
    const options = buildAiIntegrationOptions({
      openaiCompatible: [],
      providers: [openai],
    })

    expect(defaultAiChoice(options, null)).toEqual({
      integrationId: "openai",
      model: "gpt-default",
    })
  })

  test("keeps the remembered choice while its integration exists", () => {
    const options = buildAiIntegrationOptions({
      openaiCompatible: [],
      providers: [openai, gemini],
    })
    const stored = { integrationId: "gemini", model: "g-custom" }

    expect(defaultAiChoice(options, stored)).toEqual(stored)
  })

  test("drops a remembered choice whose integration is gone", () => {
    const options = buildAiIntegrationOptions({
      openaiCompatible: [],
      providers: [openai, gemini],
    })

    expect(
      defaultAiChoice(options, { integrationId: "claude", model: "x" }),
    ).toBeNull()
  })

  test("starts empty with several integrations and nothing remembered", () => {
    const options = buildAiIntegrationOptions({
      openaiCompatible: [],
      providers: [openai, gemini],
    })

    expect(defaultAiChoice(options, null)).toBeNull()
  })

  test("starts empty with no integration", () => {
    expect(defaultAiChoice([], null)).toBeNull()
  })
})
