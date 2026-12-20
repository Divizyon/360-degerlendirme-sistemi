"use client";

// "Pasif yap / Aktif yap" and "Sil" on a competency (Efe, 21 Ara). Same pattern
// as the question bank's ArchiveButton and DeleteButton: the Server Action
// refreshes the pages, so the list and the detail update by themselves.
import { Power, PowerOff, Trash2 } from "lucide-react";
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

import { deleteCompetencyAction, setCompetencyActiveAction } from "./actions";
import { COMPETENCIES_PATH } from "./paths";
import { COMPETENCY_MESSAGES } from "./schemas";

export const DELETE_COMPETENCY_TEXT = "Bu yetkinlik kalıcı olarak silinecek.";

/** Confirmation text: a linked competency cannot be deleted, so the dialog says so before trying. */
export function deleteConfirmText(linkedRecordCount: number): string {
  return linkedRecordCount > 0
    ? `${COMPETENCY_MESSAGES.inUse} (${linkedRecordCount} bağlı soru kaydı)`
    : DELETE_COMPETENCY_TEXT;
}

type CompetencyRef = { id: string; name: string };

export function ActiveToggleButton({ competency, isActive }: { competency: CompetencyRef; isActive: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const label = isActive ? "Pasif yap" : "Aktif yap";
  const Icon = isActive ? PowerOff : Power;

  function toggle() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await setCompetencyActiveAction({ id: competency.id, isActive: !isActive });
        if (!result.ok) setError(result.message);
      } catch {
        setError(COMPETENCY_MESSAGES.statusFailed);
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`${label}: ${competency.name}`}
        loading={isPending}
        loadingText="Kaydediliyor…"
        onClick={toggle}
      >
        <Icon aria-hidden="true" className="size-4" />
        {label}
      </Button>
      {error && (
        <StatusMessage variant="error" as="span">
          {error}
        </StatusMessage>
      )}
    </span>
  );
}

type DeleteCompetencyButtonProps = {
  competency: CompetencyRef;
  /** Bank and period questions pointing at it; any of them blocks the delete. */
  linkedRecordCount: number;
  /** The detail page goes back to the list after a delete. */
  returnToList?: boolean;
};

export function DeleteCompetencyButton({ competency, linkedRecordCount, returnToList = false }: DeleteCompetencyButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const blocked = linkedRecordCount > 0;

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteCompetencyAction({ id: competency.id });
        setOpen(false);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        if (returnToList) router.push(COMPETENCIES_PATH);
      } catch {
        setOpen(false);
        setError(COMPETENCY_MESSAGES.deleteFailed);
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Sil: ${competency.name}`}
        loading={isPending}
        loadingText="Siliniyor…"
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden="true" className="size-4" />
        Sil
      </Button>

      <AlertDialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!isPending) setOpen(nextOpen);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{blocked ? "Yetkinlik silinemez" : "Yetkinlik silinsin mi?"}</AlertDialogTitle>
            <AlertDialogDescription>{deleteConfirmText(linkedRecordCount)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" disabled={isPending}>
              {blocked ? "Kapat" : "Vazgeç"}
            </AlertDialogCancel>
            {!blocked && (
              <AlertDialogAction
                type="button"
                variant="destructive"
                loading={isPending}
                loadingText="Siliniyor…"
                disabled={isPending}
                onClick={handleConfirm}
              >
                Sil
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {error && (
        <StatusMessage variant="error" as="span">
          {error}
        </StatusMessage>
      )}
    </span>
  );
}
