import type { SocialPublishFailed } from "@chatbotx.io/utils/social-publisher"
import { logger } from "../logger"
import {
  type PublishAuthFailureCategory,
  type PublishCredentials,
  recordPublishAuthFailure,
} from "../publish-destination/credentials"

/** How long one attempt holds a target before the recovery scan may take it over. */
export const SOCIAL_POST_LEASE_MS = 10 * 60 * 1000
export const SOCIAL_POST_RECOVER_BATCH = 25
/** Shortest wait before a network-side job (a container) is read again. */
export const MIN_POLL_MS = 15 * 1000
/** A container that is not finished this long after its creation is given up (nothing was published). */
export const SOCIAL_POST_PROCESSING_TIMEOUT_MS = 2 * 60 * 60 * 1000

/** An error reduced to what is safe and useful to log. */
export const logSafe = (err: unknown): unknown =>
  err instanceof Error ? { message: err.message, name: err.name } : err

export const failure = (
  category: SocialPublishFailed["category"],
  code: string,
  message: string,
  provablyNotCreated: boolean,
): SocialPublishFailed => ({
  category,
  code,
  message,
  provablyNotCreated,
  status: "failed",
})

export const asStringMap = (
  value: Record<string, string | number | boolean>,
): Record<string, string> =>
  Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)]))

/**
 * Records a rejected token or missing permission after the target's result is
 * stored. A failure here is logged, never thrown: the result is already safe.
 */
export const recordPublishAuthFailureSafely = async (input: {
  category: PublishAuthFailureCategory
  credentials: Pick<PublishCredentials, "fence" | "publisherKey">
  workspaceId: string
}): Promise<void> => {
  try {
    await recordPublishAuthFailure(input)
  } catch (err) {
    logger.error(
      { err: logSafe(err) },
      "social-post publish: recording the auth failure failed",
    )
  }
}
