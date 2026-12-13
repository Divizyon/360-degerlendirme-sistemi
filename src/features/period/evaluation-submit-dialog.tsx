"use client";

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

type EvaluationSubmitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
};

/** Confirmation dialog shown before final evaluation submission. */
export function EvaluationSubmitDialog({
  open,
  onOpenChange,
  onConfirm,
  isSubmitting = false,
}: EvaluationSubmitDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Formu göndermek istiyor musun?</AlertDialogTitle>
          <AlertDialogDescription>
            Gönderdikten sonra cevaplarını değiştiremezsin.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Vazgeç</AlertDialogCancel>
          <AlertDialogAction type="button" onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? "Gönderiliyor…" : "Gönder"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
