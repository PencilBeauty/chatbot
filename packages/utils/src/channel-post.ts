import { z } from "zod"

/**
 * What a post is, in channel-neutral terms. Each channel maps its own media
 * kinds onto one of these when it lists posts; `ChannelPost.mediaType` keeps
 * the raw provider value.
 */
export const channelPostContentTypes = z.enum([
  "text",
  "photo",
  "video",
  "reel",
  "carousel",
  "story",
  "live",
  "link",
  "audio",
  "other",
])
export type ChannelPostContentType = z.infer<typeof channelPostContentTypes>

export const channelPostLiveStatuses = z.enum(["scheduled", "live", "ended"])
export type ChannelPostLiveStatus = z.infer<typeof channelPostLiveStatuses>
