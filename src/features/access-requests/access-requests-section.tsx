"use client";

// Akran inceleme yetkisi sayfasında "Bekleyen talepler" (CU-z8r3fedk9n; plan §1.6, onaylayan yüzü).
// Onay aynı işlemde yetkiyi verir (karar #83 S1). Kendi talebine karar düğmesi gösterilmez; sunucu ve veritabanı ayrıca reddeder.
import { Check, Inbox, X, ChevronDown } from "lucide-react";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { cn } from "@/lib/utils";
import { HIT_AREA } from "@/components/ui-kit/link-button";
import type { ActionResult } from "@/lib/action-result";

import { NoteDialog } from "./note-dialog";
import { formatRequestDate } from "./request-access-card";
import type { AccessRequestRow } from "./rpc-types";
import { ACCESS_REQUEST_MESSAGES } from "./rules";

type DecideAction = (input: unknown) => Promise<ActionResult<unknown>>;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr"))
    .join("");
}

export function AccessRequestsSection({
  pending,
  decided,
  currentUserId,
  onDecide,
}: {
  pending: AccessRequestRow[];
  decided: AccessRequestRow[];
  currentUserId: string;
  onDecide: DecideAction;
}) {
  const [rejectTarget, setRejectTarget] = useState<AccessRequestRow | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function approve(row: AccessRequestRow) {
    setFeedback(null);
    setBusyId(row.id);
    startTransition(async () => {
      try {
        const result = await onDecide({ requestId: row.id, approve: true });
        setFeedback(
          result.ok
            ? { type: "success", message: `${ACCESS_REQUEST_MESSAGES.approved} (${row.requester_name})` }
            : { type: "error", message: result.message },
        );
      } catch {
        setFeedback({ type: "error", message: ACCESS_REQUEST_MESSAGES.decideFailed });
      } finally {
        setBusyId(null);
      }
    });
  }

  return (
    <section aria-labelledby="access-requests-title" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 id="access-requests-title" className="text-base font-semibold text-[var(--text-primary)]">
          Bekleyen talepler
        </h2>
        <Badge variant={pending.length > 0 ? "warning" : "neutral"}>{pending.length}</Badge>
      </div>
      {feedback && (
        <StatusMessage variant={feedback.type === "success" ? "success" : "error"} appearance="box">
          {feedback.message}
        </StatusMessage>
      )}

      {pending.length === 0 ? (
        <Card>
          <CardContent className="flex items-center gap-3 p-5 text-sm text-[var(--text-secondary)]">
            <Inbox aria-hidden="true" className="size-5" />
            Bekleyen yetki talebi yok.
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {pending.map((row) => {
            const own = row.requester_id === currentUserId;
            return (
              <li key={row.id}>
                <Card className="h-full">
                  <CardContent className="flex h-full flex-col gap-3 p-5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--bg-card)] text-xs font-semibold"
                      >
                        {initials(row.requester_name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{row.requester_name}</p>
                        <p className="text-xs tabular-nums text-[var(--text-secondary)]">
                          {formatRequestDate(row.created_at)} · Hesap yetkisi
                        </p>
                      </div>
                    </div>
                    <p className="flex-1 text-sm text-[var(--text-secondary)]">
                      {row.note ? `“${row.note}”` : "Not eklenmemiş."}
                    </p>
                    {own ? (
                      <p className="text-xs text-[var(--text-secondary)]">Kendi talebine karar veremezsin.</p>
                    ) : (
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => (setFeedback(null), setRejectTarget(row))}
                        >
                          <X aria-hidden="true" className="size-4" /> Reddet
                        </Button>
                        <Button type="button" size="sm" disabled={busyId !== null} onClick={() => approve(row)}>
                          <Check aria-hidden="true" className="size-4" />
                          {busyId === row.id ? "Onaylanıyor…" : "Onayla"}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {decided.length > 0 && (
        <details className="group rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] px-5 py-3 text-sm">
          <summary className={cn(buttonVariants({ variant: "outline", size: "sm" }), HIT_AREA, "list-none [&::-webkit-details-marker]:hidden")}>
            Karar verilen talepler ({decided.length})
            <ChevronDown aria-hidden="true" className="transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {decided.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2">
                <Badge variant={row.status === "approved" ? "success" : "error"}>
                  {row.status === "approved" ? "Onaylandı" : "Reddedildi"}
                </Badge>
                <span className="font-medium">{row.requester_name}</span>
                <span className="text-[var(--text-secondary)]">
                  · {row.decided_by_name ?? "—"} · {row.decided_at ? formatRequestDate(row.decided_at) : "—"}
                  {row.decision_note ? ` · “${row.decision_note}”` : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <NoteDialog
        open={rejectTarget !== null}
        title="Talep reddedilsin mi?"
        description={`${rejectTarget?.requester_name ?? ""} hesap yetkisi almayacak. İstersen nedenini yaz; talep sahibi görür.`}
        noteLabel="Ret nedeni"
        confirmLabel="Reddet"
        pendingLabel="Reddediliyor…"
        failMessage={ACCESS_REQUEST_MESSAGES.decideFailed}
        onSubmit={(note) => onDecide({ requestId: rejectTarget?.id, approve: false, note })}
        onClose={() => setRejectTarget(null)}
        onDone={() => {
          setFeedback({ type: "success", message: `${ACCESS_REQUEST_MESSAGES.declined} (${rejectTarget?.requester_name ?? ""})` });
          setRejectTarget(null);
        }}
      />
    </section>
  );
}
