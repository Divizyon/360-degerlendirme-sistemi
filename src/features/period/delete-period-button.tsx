"use client";

// Delete button with a confirmation dialog for a draft period (US 1.1.3 AC2).
// The server checks again that the period is still a draft (AC4); on success
// the list refreshes through revalidatePath in deletePeriodAction. Other pages
// (period page, sprint page; task 048) use DeletePeriodNavigateButton, which
// passes `onDeleted` to move on or refresh.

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
import { StatusMessage } from "@/components/ui/status-message";

import { cn } from "cn";

import { deletePeriodAction } from "./actions";
import type { ButtonTrigger } from "./button-trigger";
import { isDeleteBlocked } from "./delete-period-impact";
import { DELETE_MESSAGES } from "./period-messages";
import { StrongDeleteConfirmation, type StrongDeleteConfirm } from "./strong-delete-confirmation";

export type DeletePeriodButtonProps = {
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
  /** Other text, icon or variant for the trigger; the dialog stays the same. */
  trigger?: ButtonTrigger;
  /** Extra classes for the trigger (e.g. a 44px touch target on a card). */
  triggerClassName?: string;
  /** Called after a successful delete, once the dialog is closed. */
  onDeleted?: () => void;
  /**
   * A period that has started (task 048 EK 1, local prototype): warning with
   * the counts, and the name must be typed before deleting. Omit for a draft.
   */
  strongConfirm?: StrongDeleteConfirm;
};

export function DeletePeriodButton({
  periodId,
  periodName,
  periodNameAccusative,
  open: controlledOpen,
  onOpenChange,
  trigger,
  triggerClassName,
  onDeleted,
  strongConfirm,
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
  const [typedName, setTypedName] = useState("");
  const confirmInputId = useId();
  const confirmMissing = isDeleteBlocked(strongConfirm, typedName);

  function handleOpenChange(nextOpen: boolean) {
    // Keep the dialog open (Escape, Vazgeç) while the delete is running.
    if (isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) {
      setError(null);
      setTypedName("");
    }
  }

  function handleDelete() {
    if (confirmMissing) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await deletePeriodAction(periodId);
        if (result.ok) {
          setOpen(false);
          setTypedName("");
          onDeleted?.();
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
          className={cn(buttonVariants({ variant: trigger?.variant ?? "destructive", size: "sm" }), triggerClassName)}
          aria-label={`${periodNameAccusative} sil`}
        >
          {trigger?.icon}
          {trigger?.label ?? "Sil"}
        </DialogTrigger>
      )}
      {/* No close icon: Vazgeç is the first button, so focus starts on the safe choice. */}
      <DialogPopup role="alertdialog" showCloseButton={false}>
        <DialogHeader className="pr-0">
          <DialogTitle>{periodName} silinsin mi?</DialogTitle>
          <DialogDescription>
            Soruları ve atamalarıyla birlikte kalıcı olarak silinir.
          </DialogDescription>
        </DialogHeader>
        {strongConfirm && (
          <StrongDeleteConfirmation
            confirm={strongConfirm}
            typed={typedName}
            onTypedChange={setTypedName}
            inputId={confirmInputId}
            disabled={isPending}
          />
        )}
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
            disabled={confirmMissing}
            loading={isPending}
            loadingText="Siliniyor…"
          >
            {strongConfirm ? "Kalıcı olarak sil" : "Dönemi sil"}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
