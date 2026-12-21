"use client";

// "Dönemi kapat" button and confirmation dialog (US 1.4.3, T1.4.3-01).
// - AC1, AC2: when the dialog opens, the unsubmitted tasks are read from the server
//   (not taken from the page load) and shown with their split per relation.
// - AC3–AC5: the server closes the period, marks unsubmitted tasks and computes results;
//   steps that did not finish are listed in the result message.
// After a close the period is no longer active and the button goes away, but the
// component stays in the row (period list) so the result message is not lost.
import { useEffect, useState, useTransition } from "react";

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
import { RATER_TYPE_LABELS } from "@/lib/rater-types";

import { closePeriodAction, getCloseSummaryAction } from "./actions";
import { type CloseOutcome, closeOutcome, type OpenAssignmentSummary } from "./close-period";
import { CLOSE_MESSAGES } from "./period-messages";
import { isInventorySource } from "./schemas";

type Outcome = CloseOutcome;

type ClosePeriodButtonProps = {
  periodId: string;
  /** Accusative name for the accessible label, e.g. "Sprint 3 – Ekip A dönemini". */
  periodNameAccusative: string;
  /** See isClosablePeriod; otherwise the button is not shown. */
  isClosable: boolean;
  /** deg360.period_source. Import periods have no tasks to send; the dialog warns about missing answers instead. */
  source: string;
  /**
   * Controlled mode (the row's "⋯" menu opens the dialog): no trigger button is
   * rendered; the parent owns the open state.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function ClosePeriodButton({
  periodId,
  periodNameAccusative,
  isClosable,
  source,
  open: controlledOpen,
  onOpenChange,
}: ClosePeriodButtonProps) {
  const isImport = source !== "system";
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [summary, setSummary] = useState<OpenAssignmentSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [isLoadingSummary, startLoadingSummary] = useTransition();
  const [isClosing, startClosing] = useTransition();

  // AC2: counted whenever the dialog opens (also in controlled mode, where Base UI
  // does not fire onOpenChange(true) for external open transitions).
  useEffect(() => {
    if (!open || !isClosable) return;
    let active = true;
    startLoadingSummary(async () => {
      try {
        const result = await getCloseSummaryAction(periodId);
        if (!active) return;
        if (result.ok) {
          setSummary(result.data);
          setError(null);
        } else {
          setSummary(null);
          setError(result.message);
        }
      } catch {
        if (!active) return;
        setSummary(null);
        setError(CLOSE_MESSAGES.summaryFailed);
      }
    });
    return () => {
      active = false;
    };
  }, [open, isClosable, periodId]);

  function handleOpenChange(nextOpen: boolean) {
    // The dialog stays open while the close is running (Esc, Vazgeç).
    if (isClosing) return;
    setOpen(nextOpen);
    if (nextOpen) {
      setOutcome(null);
      setSummary(null);
      setError(null);
    } else {
      setSummary(null);
      setError(null);
    }
  }

  function handleClose() {
    setError(null);
    setOutcome(null);
    startClosing(async () => {
      try {
        const result = await closePeriodAction(periodId);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setSummary(null);
        setOpen(false);
        setOutcome(closeOutcome(result.data));
      } catch {
        setError(CLOSE_MESSAGES.unexpected);
      }
    });
  }

  if (!isClosable && !outcome) return null;

  const dialog = isClosable ? (
    // Confirmation dialog: clicking outside does not close it, only Vazgeç or Esc (Design Rules, section 5).
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
      {isControlled ? null : (
        <DialogTrigger
          className={buttonVariants({ variant: "outline", size: "sm" })}
          aria-label={`${periodNameAccusative} kapat`}
        >
          Dönemi kapat
        </DialogTrigger>
      )}
      {/* No close icon: the first button is Vazgeç, focus starts on the safe choice. */}
      <DialogPopup role="alertdialog" showCloseButton={false}>
        <ClosePeriodDialogContent
          source={source}
          isImport={isImport}
          summary={summary}
          isLoadingSummary={isLoadingSummary}
          error={error}
          isClosing={isClosing}
          onCancel={() => handleOpenChange(false)}
          onConfirm={handleClose}
        />
      </DialogPopup>
    </Dialog>
  ) : null;

  if (isControlled) {
    return (
      <>
        {dialog}
        {outcome && (
          <ClosePeriodOutcome outcome={outcome} className="max-w-sm text-left whitespace-normal" />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {dialog}
      {outcome && <ClosePeriodOutcome outcome={outcome} />}
    </div>
  );
}

export function ClosePeriodDialogContent({
  source,
  isImport,
  summary,
  isLoadingSummary,
  error,
  isClosing,
  onCancel,
  onConfirm,
}: {
  source: string;
  isImport: boolean;
  summary: OpenAssignmentSummary | null;
  isLoadingSummary: boolean;
  error: string | null;
  isClosing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <DialogHeader className="pr-0">
        <DialogTitle>Dönemi kapat</DialogTitle>
        <DialogDescription>
          {isInventorySource(source)
            ? CLOSE_MESSAGES.confirmInventory
            : isImport
              ? CLOSE_MESSAGES.confirmImport
              : CLOSE_MESSAGES.confirm}
        </DialogDescription>
      </DialogHeader>
      {!isImport && <OpenAssignments summary={summary} loading={isLoadingSummary} />}
      {error && (
        <StatusMessage variant="error" className="mt-3">
          {error}
        </StatusMessage>
      )}
      {/* Primary action on the right (on top on mobile). */}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isClosing}>
          Vazgeç
        </Button>
        {/* Enabled only after the current count is shown (AC1, AC2). */}
        <Button
          type="button"
          variant="destructive"
          onClick={onConfirm}
          disabled={summary === null}
          loading={isClosing}
          loadingText="Kapatılıyor…"
        >
          Kapat
        </Button>
      </DialogFooter>
    </>
  );
}

export function ClosePeriodOutcome({
  outcome,
  className,
}: {
  outcome: CloseOutcome;
  className?: string;
}) {
  return (
    <StatusMessage
      as="div"
      variant={outcome.kind === "warning" ? "warning" : "success"}
      className={className}
    >
      <p>{outcome.text}</p>
      {outcome.steps.length > 0 && (
        <ul className="list-disc pl-5">
          {outcome.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      )}
    </StatusMessage>
  );
}

/** AC1: the number of unsubmitted tasks and their split per relation. */
function OpenAssignments({ summary, loading }: { summary: OpenAssignmentSummary | null; loading: boolean }) {
  if (loading || summary === null) {
    return loading ? (
      <p role="status" className="mt-3 text-sm text-[var(--text-secondary)]">
        Tamamlanmamış görevler sayılıyor…
      </p>
    ) : null;
  }
  if (summary.total === 0) {
    return <p className="mt-3 text-sm">Tüm görevler gönderilmiş; tamamlanmamış görev yok.</p>;
  }
  return (
    <div className="mt-3 text-sm">
      <p>
        Tamamlanmamış görev: <strong className="tabular-nums">{summary.total}</strong>
      </p>
      <ul className="list-disc pl-5">
        {summary.byRaterType.map((row) => (
          <li key={row.raterType}>
            {RATER_TYPE_LABELS[row.raterType]}: <span className="tabular-nums">{row.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
