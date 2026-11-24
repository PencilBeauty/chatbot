import { z } from "zod"
import { socialAccountOperations } from "@/features/social-accounts/lib/social-account-operations"
import { socialDestinationPublishingSettingsResource } from "@/features/social-accounts/schema"
import {
  workspaceAuthorizedMidddleware,
  workspacePermissionMiddleware,
} from "@/middlewares/auth"
import { authorizedAPI } from "@/orpc"
import { publishDestinationOperations } from "../lib/operations"
import {
  listPublishDestinationsRequest,
  listPublishDestinationsResponse,
  publishDestinationIdRequest,
} from "../schema"

const tags = ["Post destinations"]
const inWorkspace = { workspaceId: z.string() }
const base = "/workspaces/{workspaceId}/post-destinations"

/**
 * The Posts page's session procedures. They call the same operations as the
 * public API (`api/public.ts`), behind the `broadcast` page permission.
 */
export const publishDestinationsAPIs = {
  privateListPublishDestinationsAPI: authorizedAPI
    .route({
      method: "GET",
      path: `${base}`,
      summary: "List post destinations",
      tags,
    })
    .input(listPublishDestinationsRequest.extend(inWorkspace))
    .output(listPublishDestinationsResponse)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .use(
      workspacePermissionMiddleware("broadcast"),
      (input) => input.workspaceId,
    )
    .handler(
      async ({ input }) => await publishDestinationOperations.list(input),
    ),

  privateGetPublishingSettingsAPI: authorizedAPI
    .route({
      method: "GET",
      path: `${base}/{id}/publishing-settings`,
      summary: "Get destination publishing settings",
      tags,
    })
    .input(publishDestinationIdRequest.extend(inWorkspace))
    .output(socialDestinationPublishingSettingsResource)
    .use(workspaceAuthorizedMidddleware, (input) => input.workspaceId)
    .use(
      workspacePermissionMiddleware("broadcast"),
      (input) => input.workspaceId,
    )
    .handler(
      async ({ input }) =>
        await socialAccountOperations.publishingSettings({
          destinationId: input.id,
          workspaceId: input.workspaceId,
        }),
    ),
}
