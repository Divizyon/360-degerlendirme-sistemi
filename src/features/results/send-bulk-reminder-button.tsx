"use client";

import { useRouter } from "next/navigation";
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
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { sendBulkRemindersAction, sendTeamRemindersAction } from "./actions";
import { formatBulkReminderResultMessage, REMINDER_MESSAGES } from "./reminders";

export type BulkReminderFeedback = {
  kind: "success" | "info" | "error";
  message: string;
};

type SendBulkReminderButtonProps = {
  periodId: string;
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
};

export function SendBulkReminderButton({
  periodId,
  onFeedback,
  initialFeedback = null,
  label = "Hepsine hatırlat",
  ariaLabel,
  team,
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
        const result = team
          ? await sendTeamRemindersAction(periodId, team.key)
          : await sendBulkRemindersAction(periodId);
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
        variant="secondary"
        className="shrink-0 whitespace-nowrap"
        loading={isPending}
        loadingText="Gönderiliyor…"
        disabled={isPending}
        onClick={() => setOpen(true)}
        aria-label={ariaLabel}
      >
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
