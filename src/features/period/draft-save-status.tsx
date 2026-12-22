// Taslak değerlendirmeler: the save state of a create flow's draft, next to its
// actions. "Kaydedildi · 14:32" / "Kaydediliyor…" / "Kaydedilemedi"; after a
// conflict or a deleted draft, a warning with what the user can do.
import Link from "next/link";
import { CircleCheck, CircleX } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import type { DraftSaveStatus } from "./draft-saver";
import { DRAFT_MESSAGES, DRAFTS_BUTTON_LABEL, DRAFTS_PATH, formatDraftClock } from "./evaluation-drafts";

/** `?taslak=<id>` could not be opened: the message and the way back to the list. */
export function DraftOpenError({ message }: { message: string }) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
      <StatusMessage variant="error" appearance="box">
        {message}
      </StatusMessage>
      <Link href={DRAFTS_PATH} className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        {DRAFTS_BUTTON_LABEL}
      </Link>
    </div>
  );
}

export const DRAFT_STATUS_LABELS = {
  saving: "Kaydediliyor…",
  error: "Kaydedilemedi",
} as const;

export function draftSavedLabel(at: string): string {
  const clock = formatDraftClock(at);
  return clock ? `Taslak kaydedildi · ${clock}` : "Taslak kaydedildi";
}

export function DraftSaveStatusText({ status }: { status: DraftSaveStatus }) {
  // The live region stays so a screen reader hears each change.
  return (
    <p
      role="status"
      aria-live="polite"
      data-slot="draft-save-status"
      className={
        status.kind === "error"
          ? "flex items-center gap-1.5 text-sm text-[var(--status-error-fg)]"
          : "flex items-center gap-1.5 text-sm text-[var(--text-secondary)]"
      }
    >
      {status.kind === "saved" && <CircleCheck className="size-4 shrink-0" aria-hidden="true" />}
      {status.kind === "error" && <CircleX className="size-4 shrink-0" aria-hidden="true" />}
      {status.kind === "saving" && DRAFT_STATUS_LABELS.saving}
      {status.kind === "saved" && draftSavedLabel(status.at)}
      {status.kind === "error" && DRAFT_STATUS_LABELS.error}
    </p>
  );
}

/** Shown above the flow when saving stopped: someone else saved, or the draft was deleted. */
export function DraftConflictNotice({
  status,
  onReload,
  onSaveAsNew,
}: {
  status: DraftSaveStatus;
  onReload: () => void;
  onSaveAsNew: () => void;
}) {
  if (status.kind !== "conflict" && status.kind !== "notFound") return null;
  const conflict = status.kind === "conflict";
  return (
    <div data-slot="draft-conflict" className="flex flex-col gap-3">
      <StatusMessage variant="warning" appearance="box">
        {conflict
          ? `${DRAFT_MESSAGES.conflict} Değişikliklerin kaydedilmiyor.`
          : `${DRAFT_MESSAGES.notFound} Değişikliklerin kaydedilmiyor.`}
      </StatusMessage>
      <div className="flex flex-wrap gap-2">
        {conflict && (
          <Button type="button" variant="outline" onClick={onReload}>
            Son hâli yükle
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onSaveAsNew}>
          {conflict ? "Benimkini ayrı taslak olarak kaydet" : "Yeni taslak olarak kaydet"}
        </Button>
      </div>
    </div>
  );
}
