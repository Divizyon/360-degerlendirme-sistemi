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
  /**
   * Where focus goes when the dialog closes. Returns the first missing
   * question after a refused send (US 4.5.2 AC2); otherwise the send button.
   */
  finalFocus?: () => HTMLElement | null;
};

/** Confirmation dialog shown before final evaluation submission. */
export function EvaluationSubmitDialog({
  open,
  onOpenChange,
  onConfirm,
  isSubmitting = false,
  finalFocus,
}: EvaluationSubmitDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
    >
      {/* null: no special target, so the dialog returns focus as usual (true). */}
      <AlertDialogContent finalFocus={finalFocus ? () => finalFocus() ?? true : undefined}>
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
