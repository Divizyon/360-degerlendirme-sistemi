"use client";

// "Sonuçları onayla" butonu ve onay penceresi (US 3.1.5). Sunucu dönemin hâlâ kapalı ve onay
// bekliyor olduğunu yeniden denetler (AC1); başarıda ekran revalidatePath ile yenilenir ve
// "Onaylandı" bilgisi görünür (AC3).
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

import { approveResultsAction } from "./actions";
import { RESULT_MESSAGES } from "./messages";

export function ApproveResultsButton({
  periodId,
  description = "Dönemin sonuçları onaylanacak. Sonuçlar yayımlanana kadar yeniden hesaplanabilir; onay korunur.",
}: {
  periodId: string;
  description?: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpenChange(nextOpen: boolean) {
    // Onay sürerken pencere kapanmaz (Esc, Vazgeç).
    if (isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) setError(null);
  }

  function handleApprove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await approveResultsAction(periodId);
        if (result.ok) {
          setOpen(false);
          return;
        }
        setError(result.message);
      } catch {
        setError(RESULT_MESSAGES.unexpected);
      }
    });
  }

  return (
    // Onay penceresi: dışarı tıklamak kapatmaz, yalnızca Vazgeç ya da Esc (Design Rules, bölüm 5).
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      {/* Bölümün birincil butonu "Sonuçları hesapla"; bu ikincil (Design Rules, bölüm 5). */}
      <DialogTrigger className={buttonVariants({ variant: "secondary" })}>Sonuçları onayla</DialogTrigger>
      {/* Kapatma ikonu yok: ilk buton Vazgeç, odak güvenli seçenekte başlar. */}
      <DialogPopup role="alertdialog" showCloseButton={false}>
        <DialogHeader className="pr-0">
          <DialogTitle>Sonuçları onayla</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && (
          <StatusMessage variant="error" className="mt-3">
            {error}
          </StatusMessage>
        )}
        {/* Birincil eylem sağda (mobilde üstte). */}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} disabled={isPending}>
            Vazgeç
          </Button>
          {/* loading genişliği sabit tutar ve aria-busy verir (Design Rules, bölüm 5). */}
          <Button type="button" onClick={handleApprove} loading={isPending} loadingText="Onaylanıyor…">
            Onayla
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
