"use client";

// Notlu onay diyaloğu (CU-z8r3fedk9n): talep gönderme ve reddetme için ortak. Not isteğe bağlı, en fazla 500 karakter.
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

import { ACCESS_REQUEST_NOTE_MAX_LENGTH } from "./rules";

export function NoteDialog({
  open,
  title,
  description,
  noteLabel,
  confirmLabel,
  pendingLabel,
  failMessage,
  onSubmit,
  onClose,
  onDone,
}: {
  open: boolean;
  title: string;
  description: string;
  noteLabel: string;
  confirmLabel: string;
  pendingLabel: string;
  failMessage: string;
  onSubmit: (note: string) => Promise<ActionResult<unknown>>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const tooLong = note.trim().length > ACCESS_REQUEST_NOTE_MAX_LENGTH;

  function close() {
    setNote("");
    setError(null);
    onClose();
  }

  function confirm() {
    if (tooLong) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await onSubmit(note);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setNote("");
        onDone();
      } catch {
        setError(failMessage);
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <Field>
          <FieldLabel htmlFor="access-request-note">{noteLabel}</FieldLabel>
          <Textarea
            id="access-request-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-invalid={tooLong || undefined}
            rows={3}
          />
          <FieldDescription className="tabular-nums">
            İsteğe bağlı · {note.trim().length} / {ACCESS_REQUEST_NOTE_MAX_LENGTH}
          </FieldDescription>
          {tooLong && <FieldError>Not en fazla {ACCESS_REQUEST_NOTE_MAX_LENGTH} karakter olabilir.</FieldError>}
        </Field>
        {error && <FieldError>{error}</FieldError>}
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={isPending}>
            Vazgeç
          </AlertDialogCancel>
          <AlertDialogAction type="button" onClick={confirm} disabled={isPending || tooLong}>
            {isPending ? pendingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
