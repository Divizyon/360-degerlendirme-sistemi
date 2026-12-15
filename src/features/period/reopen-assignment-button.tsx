"use client";

// "Geri aç" button with a confirmation dialog (T1.5.1-03, AC5). The program
// team writes a reason; the server checks role, assignment and period again,
// and deg360.reopen_assignment writes the audit record.

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { StatusMessage } from "@/components/ui/status-message";
import { Textarea } from "@/components/ui/textarea";
import { countCharacters } from "@/lib/answer-rules";

import { reopenAssignmentAction } from "./evaluation-actions";
import {
  REOPEN_MESSAGES,
  REOPEN_REASON_MAX_LENGTH,
  reopenReasonSchema,
} from "./reopen-assignment";

type ReopenAssignmentButtonProps = {
  assignmentId: string;
  /** Who sent the form, e.g. "Ayşe Yılmaz"; used in the button's accessible name. */
  raterName: string;
};

export function ReopenAssignmentButton({ assignmentId, raterName }: ReopenAssignmentButtonProps) {
  const router = useRouter();
  const reasonId = useId();
  const reasonHintId = useId();
  const reasonErrorId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(nextOpen: boolean) {
    // Keep the dialog open (Escape, Vazgeç) while the reopen is running.
    if (isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) {
      setReason("");
      setReasonError(null);
      setError(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    // Same rule as the server, so the rater sees the problem at once.
    const checked = reopenReasonSchema.safeParse(reason);
    if (!checked.success) {
      setReasonError(checked.error.issues[0]?.message ?? REOPEN_MESSAGES.reasonRequired);
      return;
    }
    setReasonError(null);

    startTransition(async () => {
      try {
        const result = await reopenAssignmentAction({ assignmentId, reason: checked.data });
        if (result.ok) {
          setOpen(false);
          setReason("");
          router.refresh();
          return;
        }
        const fieldMessage = result.fieldErrors?.reason?.[0];
        if (fieldMessage) setReasonError(fieldMessage);
        else setError(result.message);
      } catch {
        setError(REOPEN_MESSAGES.failed);
      }
    });
  }

  const length = countCharacters(reason.trim());

  return (
    // A confirmation, so a click outside does not close it (only Vazgeç or
    // Escape do). Design Rules, section 5 "Onay penceresi".
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      <DialogTrigger
        className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-11" })}
        aria-label={`${raterName} kişisinin formunu geri aç`}
      >
        Geri aç
      </DialogTrigger>
      <DialogPopup role="alertdialog" showCloseButton={false}>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <DialogHeader className="pr-0">
            <DialogTitle>Formu geri aç</DialogTitle>
            <DialogDescription>
              Değerlendirici formu yeniden düzenleyebilecek. Bu işlem kayıt altına alınır.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={reasonId}>Geri açma gerekçesi</Label>
            <Textarea
              id={reasonId}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                if (reasonError) setReasonError(null);
              }}
              required
              disabled={isPending}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? `${reasonHintId} ${reasonErrorId}` : reasonHintId}
            />
            <p
              id={reasonHintId}
              className={
                length > REOPEN_REASON_MAX_LENGTH
                  ? "text-sm text-[var(--status-error-fg)]"
                  : "text-sm text-[var(--text-secondary)]"
              }
            >
              {length}/{REOPEN_REASON_MAX_LENGTH}
            </p>
            {reasonError && (
              <StatusMessage variant="error" className="font-medium" id={reasonErrorId}>
                {reasonError}
              </StatusMessage>
            )}
          </div>

          {error && (
            <StatusMessage variant="error">
              {error}
            </StatusMessage>
          )}

          {/* Primary action on the right (on top on mobile). */}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
            >
              Vazgeç
            </Button>
            {/* loading keeps the button width and sets aria-busy (Design Rules, section 5). */}
            <Button type="submit" loading={isPending} loadingText="Geri açılıyor…">
              Geri aç
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
