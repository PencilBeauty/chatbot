import type { PostHandlers } from "@chatbotx.io/sdk"
import { getManagedPost, listPagePosts } from "../apis/post"
import type { MessengerAuthValue } from "../schema"

export const postHandlers: PostHandlers<MessengerAuthValue> = {
  listPosts: async ({ ctx, data }) =>
    await listPagePosts({
      auth: ctx.auth,
      cursor: data.cursor,
      limit: data.limit,
    }),
  getPost: async ({ ctx, data }) =>
    await getManagedPost({ auth: ctx.auth, postId: data.postId }),
}
