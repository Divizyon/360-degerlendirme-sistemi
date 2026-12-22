"use client";

// Iteration select of the inventory questions page (CU-z8r3fece71, B-22).
// Choosing an iteration opens it. The select always shows the iteration that is open,
// so the questions below are never saved to a different one.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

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
import { Field, FieldLabel } from "@/components/ui/field";

import { type Iteration, questionSetHref } from "./question-set";
import { selectClassName } from "@/features/period/form-styles";

type IterationPickerProps = {
  iterations: Iteration[];
  /** The open iteration; null before one is chosen. */
  selectedId: number | null;
  /** Ask before leaving: the form has changes that are not saved. */
  hasUnsavedChanges?: boolean;
  disabled?: boolean;
  /** Page that shows the set (see questionSetHref); defaults to /envanter-sorulari. */
  basePath?: string;
};

export function IterationPicker({
  iterations,
  selectedId,
  hasUnsavedChanges = false,
  disabled = false,
  basePath,
}: IterationPickerProps) {
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();
  /** Chosen while there are unsaved changes; waits for the answer in the dialog. */
  const [waitingId, setWaitingId] = useState<number | null>(null);

  function open(iterationId: number) {
    startOpening(() => router.push(questionSetHref(iterationId, basePath)));
  }

  function handleChange(value: string) {
    const iterationId = Number(value);
    if (hasUnsavedChanges) setWaitingId(iterationId);
    else open(iterationId);
  }

  return (
    <>
      <Field className="w-full max-w-xs">
        <FieldLabel htmlFor="iterasyon">Dönemler</FieldLabel>
        <select
          id="iterasyon"
          value={selectedId ?? ""}
          onChange={(event) => handleChange(event.target.value)}
          disabled={disabled}
          className={selectClassName}
        >
          {selectedId === null && (
            <option value="" disabled>
              İterasyon seçin
            </option>
          )}
          {iterations.map((iteration) => (
            <option key={iteration.id} value={iteration.id}>
              {iteration.name}
            </option>
          ))}
        </select>
        {isOpening && (
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            Yükleniyor…
          </p>
        )}
      </Field>

      <AlertDialog open={waitingId !== null} onOpenChange={(isOpen) => !isOpen && setWaitingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kaydedilmemiş değişiklikler var</AlertDialogTitle>
            <AlertDialogDescription>
              Başka bir döneme geçerseniz bu dönemde yaptığınız değişiklikler kaybolur.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost">Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              variant="destructive"
              onClick={() => {
                if (waitingId !== null) open(waitingId);
                setWaitingId(null);
              }}
            >
              Kaydetmeden geç
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
