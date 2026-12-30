import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const integrationContextEnv = () =>
  createEnv({
    server: {
      NEXT_PUBLIC_EDITION: z
        .enum(["community", "enterprise", "cloud"])
        .default("community"),
      // Product name in the tab title, emails and sidebar when no tenant
      // brand applies. One value per deployment.
      APP_NAME: z.string().trim().min(1).default("ChatbotX"),
      NEXT_PUBLIC_BUILDER_URL: z.url().default("http://localhost:3123"),
      NEXT_PUBLIC_STORAGE_URL: z.url().optional(),
      FORCE_PUBLIC_HTTPS: z.stringbool().optional().default(false),
      REALTIME_BROADCAST_SECRET: z.string().min(32),
      REDIS_REALTIME_URL: z.url().optional(),
      REDIS_URL: z.url(),
    },
    runtimeEnv: process.env,
    skipValidation: process.env.SKIP_ENV_CHECK === "true",
  })
