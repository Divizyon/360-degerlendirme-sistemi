"use client";

// "Çıkar" (050 EK 1): ends the person's membership in the sprint's squad
// (left_on = today, no delete). The action checks session and permission again.
import { useState, useTransition } from "react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { removeSprintParticipantAction } from "./actions";
import { PARTICIPANT_MESSAGES } from "./schemas";
import { SMALL_TOUCH_TARGET } from "./touch-target";

export function RemoveParticipantButton({
  sprintId,
  userId,
  fullName,
}: {
  sprintId: number;
  userId: string;
  fullName: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await removeSprintParticipantAction(sprintId, userId);
        if (!result.ok) setError(result.message);
      } catch {
        setError(PARTICIPANT_MESSAGES.removeUnexpected);
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn(SMALL_TOUCH_TARGET)}
        aria-label={`${fullName}: sprintten çıkar`}
        onClick={remove}
        loading={pending}
        loadingText="Çıkarılıyor…"
      >
        Çıkar
      </Button>
      {error ? <StatusMessage variant="error">{error}</StatusMessage> : null}
    </div>
  );
}
