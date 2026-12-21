"use client";

import { useRouter } from "next/navigation";
import type * as React from "react";
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { sendBulkRemindersAction, sendTeamRemindersAction } from "./actions";
import { combineBulkReminderResults, formatBulkReminderResultMessage, REMINDER_MESSAGES } from "./reminders";

export type BulkReminderFeedback = {
  kind: "success" | "info" | "error";
  message: string;
};

type SendBulkReminderButtonProps = {
  /** One period, or several (049: the open evaluations of a program period, reminded one by one). */
  periodId: string | readonly string[];
  onFeedback?: (feedback: BulkReminderFeedback | null) => void;
  initialFeedback?: BulkReminderFeedback | null;
  /** Button text; the team detail page says "Eksiklere hatırlat" (Efe rev35). */
  label?: string;
  /** Accessible name when the visible text needs more context (e.g. that it is period-wide). */
  ariaLabel?: string;
  /**
   * Remind only this team (Efe rev47, team detail page): `key` is the team key (`teamFilterKey`,
   * a team id or "none"). The server picks the people; without it the whole period is reminded.
   */
  team?: { key: string; name: string };
  /**
   * Icon, variant or size for the trigger (period page prototype); the text
   * comes from `label`, the dialog and the action stay the same.
   */
  trigger?: {
    icon?: React.ReactNode;
    variant?: ButtonProps["variant"];
    size?: ButtonProps["size"];
  };
};

export function SendBulkReminderButton({
  periodId,
  onFeedback,
  initialFeedback = null,
  label = "Hepsine hatırlat",
  ariaLabel,
  team,
  trigger,
}: SendBulkReminderButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<BulkReminderFeedback | null>(initialFeedback);

  function updateFeedback(next: BulkReminderFeedback | null) {
    setFeedback(next);
    onFeedback?.(next);
  }

  function handleConfirm() {
    updateFeedback(null);
    startTransition(async () => {
      try {
        const periodIds = typeof periodId === "string" ? [periodId] : periodId;
        const results = [];
        for (const id of periodIds) {
          results.push(team ? await sendTeamRemindersAction(id, team.key) : await sendBulkRemindersAction(id));
        }
        const result = combineBulkReminderResults(results);
        setOpen(false);
        if (!result.ok) {
          updateFeedback({ kind: "error", message: result.message });
          return;
        }
        updateFeedback({
          kind: result.data.sent > 0 ? "success" : "info",
          message: formatBulkReminderResultMessage(result.data),
        });
        if (result.data.sent > 0) {
          router.refresh();
        }
      } catch {
        setOpen(false);
        updateFeedback({ kind: "error", message: REMINDER_MESSAGES.sendFailed });
      }
    });
  }

  return (
    <div className={onFeedback ? "shrink-0" : "flex flex-col items-start gap-2 sm:items-end"}>
      <Button
        type="button"
        variant={trigger?.variant ?? "secondary"}
        size={trigger?.size}
        className="shrink-0 whitespace-nowrap"
        loading={isPending}
        loadingText="Gönderiliyor…"
        disabled={isPending}
        onClick={() => setOpen(true)}
        aria-label={ariaLabel}
      >
        {trigger?.icon}
        {label}
      </Button>

      <AlertDialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!isPending) setOpen(nextOpen);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {team ? `${team.name} ekibine hatırlatma gönderilsin mi?` : "Hepsine hatırlatma gönderilsin mi?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {team
                ? `${team.name} ekibinde bekleyen değerlendirmesi olan katılımcıların hepsine hatırlatma bildirimi gönderilir; bugün hatırlatılmış olanlara da yeniden gider.`
                : "Bekleyen değerlendirmesi olan tüm katılımcılara hatırlatma bildirimi gönderilir. Bugün zaten hatırlatılan kişiler atlanır."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" disabled={isPending}>
              Vazgeç
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              loading={isPending}
              loadingText="Gönderiliyor…"
              disabled={isPending}
              onClick={handleConfirm}
            >
              Hatırlatmaları gönder
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {!onFeedback && feedback && (
        <StatusMessage variant={feedback.kind}>{feedback.message}</StatusMessage>
      )}
    </div>
  );
}
