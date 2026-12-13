"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { generatePeriodAssignmentsAction } from "./actions";

type Feedback =
  | { kind: "success"; message: string }
  | { kind: "error"; message: string }
  | null;

type GenerateAssignmentsButtonProps = {
  periodId: string;
};

export function GenerateAssignmentsButton({
  periodId,
}: GenerateAssignmentsButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>(null);

  function handleGenerate() {
    setFeedback(null);
    startTransition(async () => {
      const result = await generatePeriodAssignmentsAction(periodId);
      if (!result.ok) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      const { created, warning } = result.data;
      const baseMessage =
        created > 0
          ? `${created} yeni atama oluşturuldu.`
          : "Yeni atama oluşturulmadı; mevcut atamalar güncel.";
      setFeedback({
        kind: "success",
        message: warning ? `${baseMessage} ${warning}` : baseMessage,
      });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button
        type="button"
        onClick={handleGenerate}
        loading={isPending}
        loadingText="Oluşturuluyor…"
      >
        Atamaları oluştur
      </Button>
      {feedback?.kind === "success" && (
        <p role="status" className="text-sm text-[var(--status-success-fg)]">
          {feedback.message}
        </p>
      )}
      {feedback?.kind === "error" && (
        <p role="alert" className="text-sm text-[var(--status-error-fg)]">
          {feedback.message}
        </p>
      )}
    </div>
  );
}
