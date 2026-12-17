"use client";

// "Sonuçları hesapla" butonu (US 3.1.2). Hesaplama sunucuda yapılır; buton yalnızca
// Server Action'ı çağırır ve sonucu duyurur.
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { computeResultsAction } from "./actions";
import { RESULT_MESSAGES } from "./messages";

type Message = { kind: "status" | "alert"; text: string };

export function ComputeResultsButton({ periodId, hasResults }: { periodId: string; hasResults: boolean }) {
  const [message, setMessage] = useState<Message | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await computeResultsAction(periodId);
        setMessage(
          result.ok
            ? {
                kind: "status",
                text: `Sonuçlar hesaplandı: ${result.data.participantCount} katılımcıdan ${result.data.scoredCount} kişinin genel puanı oluştu.`,
              }
            : { kind: "alert", text: result.message },
        );
      } catch {
        setMessage({ kind: "alert", text: RESULT_MESSAGES.unexpected });
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={handleClick} disabled={isPending}>
        {isPending ? "Hesaplanıyor…" : hasResults ? "Sonuçları yeniden hesapla" : "Sonuçları hesapla"}
      </Button>
      {message && (
        <StatusMessage variant={message.kind === "alert" ? "error" : "success"}>
          {message.text}
        </StatusMessage>
      )}
    </div>
  );
}
