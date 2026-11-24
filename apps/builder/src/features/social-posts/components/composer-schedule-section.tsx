"use client"

import type { RecurrenceRule } from "@chatbotx.io/utils/recurrence"
import { useTranslations } from "next-intl"
import type { ComposerPost } from "../lib/composer-state"
import { isRepeatValid, RepeatControl } from "./repeat-control"
import { ScheduleControl } from "./schedule-control"

/** Repeat rule and one-off schedule: a repeating post is a template and is never scheduled itself. */
export const ComposerScheduleSection = ({
  disabled,
  isTooSoon,
  onRepeatChange,
  onScheduleChange,
  repeat,
  scheduleAt,
  socialPost,
  timezone,
  workspaceId,
}: {
  disabled: boolean
  isTooSoon: boolean
  onRepeatChange: (repeat: RecurrenceRule | null) => void
  onScheduleChange: (value: Date | undefined) => void
  repeat: RecurrenceRule | null
  scheduleAt: Date | undefined
  socialPost: ComposerPost | undefined
  timezone: string
  workspaceId: string
}) => {
  const t = useTranslations()

  return (
    <>
      {socialPost?.parentSocialPostId ? null : (
        <RepeatControl
          disabled={disabled}
          onChange={onRepeatChange}
          repeat={repeat}
          series={socialPost?.recurrence}
          socialPostId={socialPost?.id}
          timezone={timezone}
          workspaceId={workspaceId}
        />
      )}
      {repeat ? (
        <p className="text-muted-foreground text-sm">
          {t("composer.repeatScheduleOff")}
        </p>
      ) : (
        <ScheduleControl
          disabled={disabled}
          isTooSoon={isTooSoon}
          onChange={onScheduleChange}
          timezone={timezone}
          value={scheduleAt}
        />
      )}
      {repeat && !isRepeatValid(repeat) ? (
        <p className="text-destructive text-sm" role="alert">
          {t("composer.repeatInvalid")}
        </p>
      ) : null}
    </>
  )
}
