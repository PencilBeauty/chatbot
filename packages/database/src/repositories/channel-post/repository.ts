import type { ChannelPostContentType } from "@chatbotx.io/utils/channel-post"
import {
  and,
  type DatabaseClient,
  db,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "../../client"
import {
  channelPostModel,
  inboxModel,
  socialPostTargetModel,
} from "../../schema"
import { likeContains } from "../../utils"

export type ChannelPostMetadata = {
  caption: string | null
  mediaType: string | null
  permalink: string | null
  publishedAt: Date | null
  thumbnail: string | null
}

/** What a publish already knows about the post it just made. */
export type PublishedChannelPostKnown = {
  caption: string | null
  contentType: ChannelPostContentType | null
  permalink: string | null
  publishedAt: Date | null
  thumbnail: string | null
}

export type ChannelPostFilterCursor = {
  id: string
  // PostgreSQL timestamps carry microseconds while JavaScript Dates carry
  // milliseconds. Keep node-postgres's raw value through the cursor so a
  // keyset boundary never rounds and skips posts created in the same ms.
  sortAt: string
}

const channelPostScope = (workspaceId: string) =>
  eq(channelPostModel.workspaceId, workspaceId)

export const channelPostRepository = {
  async findByExternalId(
    input: { channel: string; externalPostId: string; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<{
    hideComments: boolean
    hidePhoneComments: boolean
    id: string
    integrationId: string
    metadataFetchedAt: Date | null
    skipComments: boolean
  } | null> {
    const [row] = await tx
      .select({
        hideComments: channelPostModel.hideComments,
        hidePhoneComments: channelPostModel.hidePhoneComments,
        id: channelPostModel.id,
        integrationId: channelPostModel.integrationId,
        metadataFetchedAt: channelPostModel.metadataFetchedAt,
        skipComments: channelPostModel.skipComments,
      })
      .from(channelPostModel)
      .where(
        and(
          channelPostScope(input.workspaceId),
          eq(channelPostModel.channel, input.channel),
          eq(channelPostModel.externalPostId, input.externalPostId),
        ),
      )
      .limit(1)

    return row ?? null
  },

  /**
   * The stored caption of a post, or `null` when the post is not tracked or
   * its metadata was never fetched. A post whose metadata was fetched but has
   * no caption answers `""`, so a caller can tell "no hashtags" from "unknown".
   */
  async findCaptionByExternalId(
    input: { channel: string; externalPostId: string; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<string | null> {
    const [row] = await tx
      .select({
        caption: channelPostModel.caption,
        metadataFetchedAt: channelPostModel.metadataFetchedAt,
      })
      .from(channelPostModel)
      .where(
        and(
          channelPostScope(input.workspaceId),
          eq(channelPostModel.channel, input.channel),
          eq(channelPostModel.externalPostId, input.externalPostId),
        ),
      )
      .limit(1)

    if (!row?.metadataFetchedAt) {
      return null
    }
    return row.caption ?? ""
  },

  async insertBare(
    input: {
      channel: string
      externalPostId: string
      inboxId: string
      integrationId: string
      sourceAccountId: string
      workspaceId: string
    },
    tx: DatabaseClient = db,
  ): Promise<string | null> {
    const [row] = await tx
      .insert(channelPostModel)
      .values({ ...input, metadataAttemptedAt: new Date() })
      .onConflictDoNothing({
        target: [
          channelPostModel.workspaceId,
          channelPostModel.channel,
          channelPostModel.externalPostId,
        ],
      })
      .returning({ id: channelPostModel.id })

    return row?.id ?? null
  },

  /**
   * Creates the row of a post we just published, or reuses the one a sync
   * already made, and fills only the columns still NULL with what the publish
   * knows: synced data is never overwritten. Always returns the row id.
   */
  async upsertPublished(
    input: {
      channel: string
      externalPostId: string
      inboxId: string
      integrationId: string
      known: PublishedChannelPostKnown
      sourceAccountId: string
      workspaceId: string
    },
    tx: DatabaseClient = db,
  ): Promise<string | null> {
    const { known, ...identity } = input
    const [row] = await tx
      .insert(channelPostModel)
      .values({ ...identity, ...known, metadataAttemptedAt: new Date() })
      .onConflictDoUpdate({
        target: [
          channelPostModel.workspaceId,
          channelPostModel.channel,
          channelPostModel.externalPostId,
        ],
        set: {
          caption: sql`COALESCE(${channelPostModel.caption}, excluded."caption")`,
          contentType: sql`COALESCE(${channelPostModel.contentType}, excluded."contentType")`,
          permalink: sql`COALESCE(${channelPostModel.permalink}, excluded."permalink")`,
          publishedAt: sql`COALESCE(${channelPostModel.publishedAt}, excluded."publishedAt")`,
          thumbnail: sql`COALESCE(${channelPostModel.thumbnail}, excluded."thumbnail")`,
        },
      })
      .returning({ id: channelPostModel.id })

    return row?.id ?? null
  },

  /** Counts one more comment carrying a phone number, atomically. */
  async incrementPhoneCommentsCount(
    input: { id: string; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<void> {
    await tx
      .update(channelPostModel)
      .set({
        phoneCommentsCount: sql`${channelPostModel.phoneCommentsCount} + 1`,
      })
      .where(
        and(
          eq(channelPostModel.id, input.id),
          channelPostScope(input.workspaceId),
        ),
      )
  },

  /**
   * Sets the phone-comment count to a value counted from the comments
   * themselves (the repair of a count that fell short); a post already at the
   * value is not written.
   */
  async setPhoneCommentsCount(
    input: { count: number; id: string; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const rows = await tx
      .update(channelPostModel)
      .set({ phoneCommentsCount: input.count })
      .where(
        and(
          eq(channelPostModel.id, input.id),
          channelPostScope(input.workspaceId),
          sql`${channelPostModel.phoneCommentsCount} IS DISTINCT FROM ${input.count}`,
        ),
      )
      .returning({ id: channelPostModel.id })
    return rows.length > 0
  },

  async updateIntegrationIfChanged(
    input: {
      channel: string
      externalPostId: string
      inboxId: string
      integrationId: string
      sourceAccountId: string
      workspaceId: string
    },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const result = await tx.execute(sql`
      UPDATE "ChannelPost"
      SET
        "integrationId" = ${input.integrationId}::bigint,
        "inboxId" = ${input.inboxId}::bigint,
        "sourceAccountId" = ${input.sourceAccountId},
        "updatedAt" = NOW()
      WHERE "workspaceId" = ${input.workspaceId}::bigint
        AND "channel" = ${input.channel}
        AND "externalPostId" = ${input.externalPostId}
        AND "integrationId" IS DISTINCT FROM ${input.integrationId}::bigint
      RETURNING "id"
    `)

    return (result.rowCount ?? 0) > 0
  },

  async claimMetadataRetry(
    input: {
      id: string
      maxRetryAgeMs: number
      retryIntervalMs: number
      workspaceId: string
    },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    // Bounded by post age: a post whose metadata never resolves within
    // `maxRetryAgeMs` stops being retried, so a deleted/inaccessible post can
    // no longer spend the inline fetch budget on every future comment. The
    // bare row remains usable (the picker falls back to the external id).
    const result = await tx.execute(sql`
      UPDATE "ChannelPost"
      SET "metadataAttemptedAt" = NOW(), "updatedAt" = NOW()
      WHERE "id" = ${input.id}::bigint
        AND "workspaceId" = ${input.workspaceId}::bigint
        AND "metadataFetchedAt" IS NULL
        AND "createdAt" > NOW() - (${input.maxRetryAgeMs}::bigint * INTERVAL '1 millisecond')
        AND "metadataAttemptedAt" < NOW() - (${input.retryIntervalMs}::int * INTERVAL '1 millisecond')
      RETURNING "id"
    `)

    return (result.rowCount ?? 0) > 0
  },

  /**
   * Fills the metadata of a bare post (the first-comment fetch). Fenced on
   * `metadataFetchedAt IS NULL`: a listing sync that finished meanwhile wrote
   * fuller, newer values and stamped it, so a slower fetch must not overwrite
   * them. Returns whether the row was written.
   */
  async saveMetadata(
    input: { id: string; metadata: ChannelPostMetadata; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const updated = await tx
      .update(channelPostModel)
      .set({
        ...input.metadata,
        // A thumbnail the sync already re-hosted is never replaced by "none".
        thumbnail: sql`COALESCE(${input.metadata.thumbnail}::text, ${channelPostModel.thumbnail})`,
        metadataFetchedAt: new Date(),
      })
      .where(
        and(
          eq(channelPostModel.id, input.id),
          channelPostScope(input.workspaceId),
          isNull(channelPostModel.metadataFetchedAt),
        ),
      )
      .returning({ id: channelPostModel.id })
    return updated.length > 0
  },

  async markMetadataAttempt(
    input: { id: string; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<void> {
    await tx
      .update(channelPostModel)
      .set({ metadataAttemptedAt: new Date() })
      .where(
        and(
          eq(channelPostModel.id, input.id),
          channelPostScope(input.workspaceId),
        ),
      )
  },

  async listFilterOptions(
    input: {
      cursor?: ChannelPostFilterCursor
      inboxId?: string
      limit: number
      search?: string
      workspaceId: string
    },
    tx: DatabaseClient = db,
  ) {
    const channelPostSortAt = sql<string>`COALESCE(${channelPostModel.publishedAt}, ${channelPostModel.createdAt})`
    const conditions = [channelPostScope(input.workspaceId)]
    if (input.inboxId) {
      conditions.push(eq(channelPostModel.inboxId, input.inboxId))
    }
    if (input.search) {
      conditions.push(
        ilike(channelPostModel.caption, likeContains(input.search)),
      )
    }
    if (input.cursor) {
      const cursorCondition = or(
        lt(channelPostSortAt, input.cursor.sortAt),
        and(
          eq(channelPostSortAt, input.cursor.sortAt),
          lt(channelPostModel.id, input.cursor.id),
        ),
      )
      if (cursorCondition) {
        conditions.push(cursorCondition)
      }
    }

    return await tx
      .select({
        caption: channelPostModel.caption,
        createdAt: channelPostModel.createdAt,
        externalPostId: channelPostModel.externalPostId,
        id: channelPostModel.id,
        inboxId: channelPostModel.inboxId,
        inboxName: inboxModel.name,
        channel: channelPostModel.channel,
        permalink: channelPostModel.permalink,
        publishedAt: channelPostModel.publishedAt,
        sortAt: channelPostSortAt,
        thumbnail: channelPostModel.thumbnail,
      })
      .from(channelPostModel)
      .innerJoin(inboxModel, eq(inboxModel.id, channelPostModel.inboxId))
      .where(and(...conditions))
      // `id DESC NULLS LAST` (not drizzle's default NULLS FIRST) so the order
      // matches ChannelPost_workspaceId_sortAt_id_idx exactly and the planner
      // serves it from the index with no Sort node. id is NOT NULL, so NULLS
      // placement changes nothing about the result.
      .orderBy(
        desc(channelPostSortAt),
        sql`${channelPostModel.id} DESC NULLS LAST`,
      )
      .limit(input.limit)
  },

  async findByIds(
    input: { ids: string[]; workspaceId: string },
    tx: DatabaseClient = db,
  ) {
    const ids = Array.from(new Set(input.ids))
    if (ids.length === 0) {
      return []
    }

    return await tx
      .select({
        caption: channelPostModel.caption,
        externalPostId: channelPostModel.externalPostId,
        id: channelPostModel.id,
        inboxId: channelPostModel.inboxId,
        inboxName: inboxModel.name,
        channel: channelPostModel.channel,
        permalink: channelPostModel.permalink,
        publishedAt: channelPostModel.publishedAt,
        thumbnail: channelPostModel.thumbnail,
      })
      .from(channelPostModel)
      .innerJoin(inboxModel, eq(inboxModel.id, channelPostModel.inboxId))
      .where(
        and(
          channelPostScope(input.workspaceId),
          inArray(channelPostModel.id, ids),
        ),
      )
  },

  /**
   * Whether a target published from Posts produced this stored post. The join
   * is scoped to the workspace on both sides, so a post id of another workspace
   * never matches.
   */
  async isPublishedFromPosts(
    input: { channelPostId: string; workspaceId: string },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const [row] = await tx
      .select({ id: socialPostTargetModel.id })
      .from(socialPostTargetModel)
      .innerJoin(
        channelPostModel,
        eq(channelPostModel.id, socialPostTargetModel.channelPostId),
      )
      .where(
        and(
          eq(socialPostTargetModel.workspaceId, input.workspaceId),
          eq(socialPostTargetModel.channelPostId, input.channelPostId),
          channelPostScope(input.workspaceId),
        ),
      )
      .limit(1)

    return row !== undefined
  },
}
