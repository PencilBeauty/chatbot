import { channelPostSyncService } from "@chatbotx.io/business"
import { ChannelError, ChannelErrorCategory } from "@chatbotx.io/sdk"
import type { LowJobRefreshChannelPost } from "@chatbotx.io/worker-config"
import { logger } from "../lib/logger"
import { resolvePostIntegration } from "./resolve-post-integration"

/**
 * Sets the post's stored phone-comment count from its comments. A failure is
 * logged and does not stop the refresh.
 */
async function reconcilePhoneCount(
  data: LowJobRefreshChannelPost["data"],
): Promise<void> {
  try {
    const result = await channelPostSyncService.reconcilePhoneCount({
      id: data.channelPostId,
      workspaceId: data.workspaceId,
    })
    if (result.repaired) {
      logger.info(
        { channelPostId: data.channelPostId, count: result.count },
        "channel-post-sync: repaired the phone-comment count",
      )
    }
  } catch (err) {
    logger.warn(
      { err, channelPostId: data.channelPostId },
      "channel-post-sync: repairing the phone-comment count failed",
    )
  }
}

/**
 * Re-reads one post from its channel: writes its current counts, or hides it
 * when the channel confirms it is gone (only an unambiguous "not found" does
 * that; any other failure leaves the post as it was) and repairs the post's
 * phone-comment count from its comments. Never throws: a refresh is a
 * convenience and runs once.
 */
export async function refreshChannelPost(
  data: LowJobRefreshChannelPost["data"],
): Promise<void> {
  try {
    const target = await channelPostSyncService.findPostRefreshTarget({
      id: data.channelPostId,
      workspaceId: data.workspaceId,
    })
    if (!target) {
      return
    }
    // First, and on its own: the repair reads only our own data, so it does not
    // depend on the channel answering.
    await reconcilePhoneCount(data)

    const { channel, ctx, integration, integrationId, sourceAccountId } =
      await resolvePostIntegration({
        channel: target.channel,
        inboxId: target.inboxId,
        workspaceId: data.workspaceId,
      })

    try {
      const observedAt = new Date()
      const item = await integration.runChannelHandler("post", "getPost", {
        ctx,
        data: { postId: target.externalPostId },
      })
      await channelPostSyncService.recordPage({
        channel,
        inboxId: target.inboxId,
        integrationId,
        items: [item],
        observedAt,
        sourceAccountId,
        thumbnailDeadline: Date.now() + 15_000,
        timezone: await channelPostSyncService.workspaceTimezone(
          data.workspaceId,
        ),
        workspaceId: data.workspaceId,
      })
    } catch (err) {
      if (
        err instanceof ChannelError &&
        err.category === ChannelErrorCategory.NOT_FOUND
      ) {
        await channelPostSyncService.markPostRemoved({
          id: data.channelPostId,
          workspaceId: data.workspaceId,
        })
        return
      }
      throw err
    }
  } catch (err) {
    logger.warn(
      { err, channelPostId: data.channelPostId },
      "channel-post-sync: refreshing a post failed",
    )
  }
}
