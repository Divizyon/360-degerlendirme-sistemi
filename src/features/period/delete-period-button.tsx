"use client";

// Delete button with a confirmation dialog for a draft period (US 1.1.3 AC2).
// The server checks again that the period is still a draft (AC4); on success
// the list refreshes through revalidatePath in deletePeriodAction.

import { useState, useTransition } from "react";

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
import { StatusMessage } from "@/components/ui/status-message";

import { deletePeriodAction } from "./actions";
import { DELETE_MESSAGES } from "./period-messages";

type DeletePeriodButtonProps = {
  periodId: string;
  /** The period as a subject, e.g. "Sprint 3 – Ekip A dönemi" (periodNames in period-list.tsx). */
  periodName: string;
  /** The same as an object, e.g. "Sprint 3 – Ekip A dönemini"; used in the button's accessible name. */
  periodNameAccusative: string;
  /**
   * Controlled mode (the row's "⋯" menu opens the dialog): no trigger button is
   * rendered; the parent owns the open state.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function DeletePeriodButton({
  periodId,
  periodName,
  periodNameAccusative,
  open: controlledOpen,
  onOpenChange,
}: DeletePeriodButtonProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(nextOpen: boolean) {
    // Keep the dialog open (Escape, Vazgeç) while the delete is running.
    if (isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) setError(null);
  }

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deletePeriodAction(periodId);
        if (result.ok) {
          setOpen(false);
          return;
        }
        setError(result.message);
      } catch {
        setError(DELETE_MESSAGES.unexpected);
      }
    });
  }

  return (
    // A confirmation, so a click outside does not close it (only Vazgeç or
    // Escape do), like an alert dialog. Design Rules, section 5 "Onay penceresi".
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      {isControlled ? null : (
        <DialogTrigger
          className={buttonVariants({ variant: "destructive", size: "sm" })}
          aria-label={`${periodNameAccusative} sil`}
        >
          Sil
        </DialogTrigger>
      )}
      {/* No close icon: Vazgeç is the first button, so focus starts on the safe choice. */}
      <DialogPopup role="alertdialog" showCloseButton={false}>
        <DialogHeader className="pr-0">
          <DialogTitle>Dönemi sil</DialogTitle>
          <DialogDescription>
            {periodName} silinecek. Döneme eklenmiş sorular ve atamalar da
            silinir. Bu işlem geri alınamaz.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <StatusMessage variant="error" className="mt-3">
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
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            loading={isPending}
            loadingText="Siliniyor…"
          >
            Dönemi sil
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
