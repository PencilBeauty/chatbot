import {
  isPostManagementChannel,
  POST_CHANNEL_CAPABILITIES,
  type PostChannelCapability,
} from "@chatbotx.io/utils/channel"

/** What a post's channel supports, or `undefined` for a channel without a post list. */
export const capabilityOfChannel = (
  channel: string,
): PostChannelCapability | undefined =>
  isPostManagementChannel(channel)
    ? POST_CHANNEL_CAPABILITIES[channel]
    : undefined

/**
 * Whether any of these channels reports live broadcasts (`liveStatus`). No
 * channel does yet, so the live filters, badges and the merge pre-selection are
 * hidden until one does.
 */
export const channelsReportLive = (channels: readonly string[]): boolean =>
  channels.some((channel) => capabilityOfChannel(channel)?.live === true)
