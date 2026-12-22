"use client";

// Akran kayıtları kilit ekranındaki "Yetki iste" (CU-z8r3fedk9n; plan §1.6, isteyen yüzü).
// Bekleyen talep varsa düğme yerine durum satırı: "Bekliyor (tarih) · İptal et".
import { Send } from "lucide-react";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import type { ActionResult } from "@/lib/action-result";

import { NoteDialog } from "./note-dialog";
import type { AccessRequestRow } from "./rpc-types";
import { ACCESS_REQUEST_MESSAGES } from "./rules";

type Action = (input: unknown) => Promise<ActionResult<unknown>>;

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });

export function formatRequestDate(value: string): string {
  return dateFormat.format(new Date(value));
}

export function RequestAccessCard({
  latest,
  onRequest,
  onCancel,
}: {
  latest: AccessRequestRow | null;
  onRequest: Action;
  onCancel: Action;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function cancel(requestId: string) {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await onCancel({ requestId });
        setFeedback(
          result.ok
            ? { type: "success", message: ACCESS_REQUEST_MESSAGES.cancelled }
            : { type: "error", message: result.message },
        );
      } catch {
        setFeedback({ type: "error", message: ACCESS_REQUEST_MESSAGES.cancelFailed });
      }
    });
  }

  const pending = latest?.status === "pending" ? latest : null;

  return (
    <div className="flex flex-col items-center gap-3">
      {pending ? (
        <p className="flex flex-wrap items-center justify-center gap-2 text-sm" data-slot="access-request-status">
          <Badge variant="warning">Bekliyor</Badge>
          <span className="tabular-nums text-[var(--text-secondary)]">{formatRequestDate(pending.created_at)}</span>
          <span aria-hidden="true">·</span>
          <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={() => cancel(pending.id)}>
            {isPending ? "İptal ediliyor…" : "İptal et"}
          </Button>
        </p>
      ) : (
        <>
          {latest?.status === "rejected" && (
            <p className="max-w-md text-sm text-[var(--text-secondary)]">
              Son talebin {latest.decided_at ? formatRequestDate(latest.decided_at) : ""} tarihinde reddedildi
              {latest.decision_note ? `: “${latest.decision_note}”` : "."} Yeniden talep gönderebilirsin.
            </p>
          )}
          <Button type="button" onClick={() => (setFeedback(null), setDialogOpen(true))}>
            <Send aria-hidden="true" className="size-4" />
            Yetki iste
          </Button>
        </>
      )}
      {feedback && <StatusMessage variant={feedback.type === "success" ? "success" : "error"}>{feedback.message}</StatusMessage>}

      <NoteDialog
        open={dialogOpen}
        title="Akran inceleme yetkisi iste"
        description="Talebin, akran inceleme yetkisi verebilen program ekibi üyelerine iletilir. Onaylanırsa yetki hemen açılır."
        noteLabel="Not"
        confirmLabel="Talep gönder"
        pendingLabel="Gönderiliyor…"
        failMessage={ACCESS_REQUEST_MESSAGES.requestFailed}
        onSubmit={(note) => onRequest({ note })}
        onClose={() => setDialogOpen(false)}
        onDone={() => {
          setDialogOpen(false);
          setFeedback({ type: "success", message: ACCESS_REQUEST_MESSAGES.requested });
        }}
      />
    </div>
  );
}
