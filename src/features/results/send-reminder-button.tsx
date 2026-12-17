"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { sendReminderAction } from "./actions";
import { REMINDER_MESSAGES } from "./reminders";

type SendReminderButtonProps = {
  periodId: string;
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
        const result = await sendReminderAction(periodId, userId);
        if (!result.ok) {
          setFeedback({ kind: "error", message: result.message });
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
