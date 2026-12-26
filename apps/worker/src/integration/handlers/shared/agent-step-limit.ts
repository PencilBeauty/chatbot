import { isStepCount } from "ai"

// Pencil patch: an agent reply may call several tools one per step (branch list,
// saved replies, knowledge search, booking, tags). Five steps ran out before any
// text, so the guest got no reply. Allow more steps and keep the last one for text.
export const AGENT_MAX_STEPS = 10

export const agentStepLimit = {
  stopWhen: isStepCount(AGENT_MAX_STEPS),
  prepareStep: ({ stepNumber }: { stepNumber: number }) =>
    stepNumber >= AGENT_MAX_STEPS - 1 ? { toolChoice: "none" as const } : {},
}
