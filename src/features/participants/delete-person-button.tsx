"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";

import { deletePersonAction } from "./actions";
import { DELETED_PARAM, PARTICIPANTS_PATH } from "./paths";
import { PERSON_EDIT_MESSAGES } from "./schemas";

/**
 * "Sil" with a confirmation. Removed → back to the list ("Kişi silindi.");
 * made passive (has evaluation records) → stays here with a message.
 */
export function DeletePersonButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ variant: "success" | "error"; message: string } | null>(null);

  function confirm() {
    setResult(null);
    startTransition(async () => {
      try {
        const response = await deletePersonAction(userId);
        if (!response.ok) {
          setOpen(false);
          setResult({ variant: "error", message: response.message });
          return;
        }
        setOpen(false);
        if (response.data.outcome === "silindi") {
          router.push(`${PARTICIPANTS_PATH}?${DELETED_PARAM}=1`);
          return;
        }
        setResult({ variant: "success", message: response.data.message });
        router.refresh();
      } catch {
        setOpen(false);
        setResult({ variant: "error", message: PERSON_EDIT_MESSAGES.deleteUnexpected });
      }
    });
  }

  return (
    <>
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" />
        Sil
      </Button>
      {result ? (
        <div className="basis-full">
          <StatusMessage variant={result.variant}>{result.message}</StatusMessage>
        </div>
      ) : null}
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!isPending) setOpen(next);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{name} silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              Bu işlem geri alınamaz. Kişinin değerlendirme kayıtları varsa silinmez, pasife alınır;
              squad üyelikleri biter ve rolleri kaldırılır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" disabled={isPending}>
              Vazgeç
            </AlertDialogCancel>
            <AlertDialogAction type="button" variant="destructive" onClick={confirm} disabled={isPending}>
              {isPending ? "Siliniyor…" : "Kişiyi sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
