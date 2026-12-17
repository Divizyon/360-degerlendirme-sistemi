"use client";

// "Arşivle" / "Arşivden çıkar" on a bank question (US 1.2.4 AC4). The Server
// Action refreshes the list, so the row moves to the other view by itself.
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { setBankQuestionArchivedAction } from "./actions";

type ArchiveButtonProps = {
  questionId: string;
  questionBody: string;
  /** true: the question is archived, so the button takes it out. */
  isArchived: boolean;
};

export function ArchiveButton({ questionId, questionBody, isArchived }: ArchiveButtonProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await setBankQuestionArchivedAction({ id: questionId, archived: !isArchived });
        if (!result.ok) setError(result.message);
      } catch {
        setError("Sorunun arşiv durumu değiştirilemedi. Lütfen tekrar deneyin.");
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        loading={isPending}
        loadingText={isArchived ? "Çıkarılıyor…" : "Arşivleniyor…"}
        onClick={toggle}
      >
        {isArchived ? "Arşivden çıkar" : "Arşivle"}
        <span className="sr-only">: {questionBody}</span>
      </Button>
      {error && (
        <StatusMessage variant="error" as="span">
          {error}
        </StatusMessage>
      )}
    </span>
  );
}
