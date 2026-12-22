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
import { COMPETENCY_MESSAGES, usedInQuestionsText } from "./schemas";

export const DELETE_COMPETENCY_TEXT = "Bu yetkinlik kalıcı olarak silinecek.";

export type DeleteDialog = {
  /** plain: "Sil"; withQuestions: "Devam et" also deletes the bank questions; blocked: only "Kapat" (and "Pasif yap"). */
  mode: "plain" | "withQuestions" | "blocked";
  title: string;
  text: string;
};

/**
 * What the delete dialog says (Efe, 21 Ara). Period questions or results block
 * the delete; bank questions alone go with it after "Devam et", if the user may
 * delete bank questions too. The Server Action checks all of this again.
 */
export function deleteDialog(counts: {
  name?: string;
  bankQuestionCount: number;
  periodQuestionCount?: number;
  periodUsageCount: number;
  canDeleteQuestions?: boolean;
}): DeleteDialog {
  const title = counts.name ? `${counts.name} yetkinliğini sil` : "Yetkinlik silinsin mi?";
  const totalQuestions = counts.bankQuestionCount + (counts.periodQuestionCount ?? 0);
  if (totalQuestions > 0) {
    return { mode: "blocked", title, text: usedInQuestionsText(totalQuestions) };
  }
  if (counts.periodUsageCount > 0) {
    return { mode: "blocked", title, text: COMPETENCY_MESSAGES.usedInResults };
  }
  return { mode: "plain", title, text: DELETE_COMPETENCY_TEXT };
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
  competency: CompetencyRef & {
    isActive: boolean;
    bankQuestionCount: number;
    periodQuestionCount?: number;
    periodUsageCount: number;
  };
  /** Kept for compatibility; unused under the strict delete rule. */
  canDeleteQuestions?: boolean;
  /** competencies:update: the blocked dialog offers "Pasif yap". */
  canEdit: boolean;
  /** The detail page goes back to the list after a delete. */
  returnToList?: boolean;
};

export function DeleteCompetencyButton({
  competency,
  canDeleteQuestions,
  canEdit,
  returnToList = false,
}: DeleteCompetencyButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dialog = deleteDialog({
    name: competency.name,
    bankQuestionCount: competency.bankQuestionCount,
    periodQuestionCount: competency.periodQuestionCount,
    periodUsageCount: competency.periodUsageCount,
    canDeleteQuestions,
  });
  const blocked = dialog.mode === "blocked";

  function run(action: () => Promise<{ ok: true } | { ok: false; message: string }>, failed: string, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        setOpen(false);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        onDone?.();
      } catch {
        setOpen(false);
        setError(failed);
      }
    });
  }

  function handleDelete() {
    run(
      () => deleteCompetencyAction({ id: competency.id, withQuestions: dialog.mode === "withQuestions" }),
      COMPETENCY_MESSAGES.deleteFailed,
      returnToList ? () => router.push(COMPETENCIES_PATH) : undefined,
    );
  }

  function handleDeactivate() {
    run(() => setCompetencyActiveAction({ id: competency.id, isActive: false }), COMPETENCY_MESSAGES.statusFailed);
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
            <AlertDialogTitle>{dialog.title}</AlertDialogTitle>
            <AlertDialogDescription>{dialog.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" disabled={isPending}>
              {blocked ? "Kapat" : "Vazgeç"}
            </AlertDialogCancel>
            {blocked && canEdit && competency.isActive && (
              <AlertDialogAction
                type="button"
                variant="secondary"
                loading={isPending}
                loadingText="Kaydediliyor…"
                disabled={isPending}
                onClick={handleDeactivate}
              >
                Pasif yap
              </AlertDialogAction>
            )}
            {!blocked && (
              <AlertDialogAction
                type="button"
                variant="destructive"
                loading={isPending}
                loadingText="Siliniyor…"
                disabled={isPending}
                onClick={handleDelete}
              >
                {dialog.mode === "withQuestions" ? "Devam et" : "Sil"}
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
