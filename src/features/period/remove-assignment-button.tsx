"use client";

import { useRouter } from "next/navigation";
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

import { removeAssignmentAction } from "./actions";
import { ASSIGNMENT_MESSAGES } from "./period-messages";

type RemoveAssignmentButtonProps = {
  periodId: string;
  assignmentId: string;
  /** Human-readable summary shown in the confirmation dialog and aria-label. */
  summary: string;
  isActivePeriod: boolean;
};

export function RemoveAssignmentButton({
  periodId,
  assignmentId,
  summary,
  isActivePeriod,
}: RemoveAssignmentButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) setError(null);
  }

  function handleRemove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await removeAssignmentAction(periodId, assignmentId);
        if (result.ok) {
          setOpen(false);
          router.refresh();
          return;
        }
        setError(result.message);
      } catch {
        setError(ASSIGNMENT_MESSAGES.removeFailed);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      <DialogTrigger
        className={buttonVariants({ variant: "destructive", size: "sm" })}
        aria-label={`${summary} atamasını kaldır`}
      >
        Kaldır
      </DialogTrigger>
      <DialogPopup role="alertdialog" showCloseButton={false}>
        <DialogHeader className="pr-0">
          <DialogTitle>Atamayı kaldır</DialogTitle>
          <DialogDescription>
            {summary} ataması kaldırılacak.{" "}
            {isActivePeriod
              ? "Dönem açık olduğu için işlem denetim kaydına yazılır ve bu atama sonuç hesaplamasına girmez."
              : "Bu atama listeden çıkarılır."}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <StatusMessage variant="error" className="mt-3">
            {error}
          </StatusMessage>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => handleOpenChange(false)}
          >
            Vazgeç
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={isPending}
            loadingText="Kaldırılıyor…"
            onClick={handleRemove}
          >
            Atamayı kaldır
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
