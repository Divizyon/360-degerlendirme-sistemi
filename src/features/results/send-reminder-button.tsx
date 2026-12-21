"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { sendReminderAction } from "./actions";
import { REMINDER_MESSAGES } from "./reminders";

type SendReminderButtonProps = {
  /** One period, or several (049: the person's open evaluations in a program period). */
  periodId: string | readonly string[];
  userId: string;
  userName: string;
};

export function SendReminderButton({
  periodId,
  userId,
  userName,
}: SendReminderButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<
    { kind: "success" | "error"; message: string } | null
  >(null);

  function handleSend() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const periodIds = typeof periodId === "string" ? [periodId] : periodId;
        const results = [];
        for (const id of periodIds) results.push(await sendReminderAction(id, userId));
        // Sent when at least one period accepted it; otherwise the first error.
        const failed = results.find((result) => !result.ok);
        if (results.length === 0 || (failed && !results.some((result) => result.ok))) {
          setFeedback({ kind: "error", message: failed && !failed.ok ? failed.message : REMINDER_MESSAGES.sendFailed });
          return;
        }
        setFeedback({ kind: "success", message: REMINDER_MESSAGES.sent });
        router.refresh();
      } catch {
        setFeedback({ kind: "error", message: REMINDER_MESSAGES.sendFailed });
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        loading={isPending}
        loadingText="Gönderiliyor…"
        onClick={handleSend}
        aria-label={`${userName} için hatırlatma gönder`}
      >
        Hatırlat
      </Button>
      {feedback?.kind === "success" && (
        <StatusMessage variant="success" as="span" className="text-xs">
          {feedback.message}
        </StatusMessage>
      )}
      {feedback?.kind === "error" && (
        <StatusMessage variant="error" as="span" className="text-xs">
          {feedback.message}
        </StatusMessage>
      )}
    </div>
  );
}
