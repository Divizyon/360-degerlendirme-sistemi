"use client";

// "Dönemi kapat" button and confirmation dialog (US 1.4.3, T1.4.3-01).
// - AC1, AC2: when the dialog opens, the unsubmitted tasks are read from the server
//   (not taken from the page load) and shown with their split per relation.
// - AC3–AC5: the server closes the period, marks unsubmitted tasks and computes results;
//   steps that did not finish are listed in the result message.
// After a close the period is no longer active and the button goes away, but the
// component stays in the row (period list) so the result message is not lost.
import { useEffect, useRef, useState, useTransition } from "react";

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
import type { ButtonTrigger } from "./button-trigger";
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
  /** Called with the result message after a successful close (for controlled mode). */
  onOutcome?: (outcome: CloseOutcome) => void;
  /**
   * Other text, icon or variant for the trigger (period page prototype:
   * "Doldurmayı kapat"); the dialog and the action stay the same. The visible
   * text is then the button's name (no aria-label), so the two never differ.
   */
  trigger?: ButtonTrigger;
};

export function ClosePeriodButton({
  periodId,
  periodNameAccusative,
  isClosable,
  source,
  open: controlledOpen,
  onOpenChange,
  onOutcome,
  trigger,
}: ClosePeriodButtonProps) {
  const isImport = source !== "system";
  const isControlled = controlledOpen !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const [summary, setSummary] = useState<OpenAssignmentSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [isLoadingSummary, startLoadingSummary] = useTransition();
  const [isClosing, startClosing] = useTransition();
  const prevControlledOpenRef = useRef(false);

  function setOpen(next: boolean) {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  function loadSummary() {
    setSummary(null);
    setError(null);
    startLoadingSummary(async () => {
      try {
        const result = await getCloseSummaryAction(periodId);
        if (result.ok) setSummary(result.data);
        else setError(result.message);
      } catch {
        setError(CLOSE_MESSAGES.summaryFailed);
      }
    });
  }

  useEffect(() => {
    if (!isControlled) return;
    if (controlledOpen && !prevControlledOpenRef.current) {
      setOutcome(null);
      loadSummary();
    } else if (!controlledOpen && prevControlledOpenRef.current) {
      setError(null);
    }
    prevControlledOpenRef.current = Boolean(controlledOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isControlled, controlledOpen, periodId]);

  function handleOpenChange(nextOpen: boolean) {
    // The dialog stays open while the close is running (Esc, Vazgeç).
    if (isClosing) return;
    setOpen(nextOpen);
    if (!isControlled) {
      if (nextOpen) {
        // AC2: counted when the dialog opens, not when the page was loaded.
        setOutcome(null);
        loadSummary();
      } else {
        setError(null);
      }
    }
  }

  function handleClose() {
    setError(null);
    startClosing(async () => {
      try {
        const result = await closePeriodAction(periodId);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        const nextOutcome = closeOutcome(result.data);
        setOpen(false);
        setOutcome(nextOutcome);
        onOutcome?.(nextOutcome);
      } catch {
        setError(CLOSE_MESSAGES.unexpected);
      }
    });
  }

  if (!isClosable && !outcome) return null;

  return (
    <div className={isControlled && !outcome ? "contents" : "flex flex-col items-start gap-2 whitespace-normal"}>
      {isClosable && (
        // Confirmation dialog: clicking outside does not close it, only Vazgeç or Esc (Design Rules, section 5).
        <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
          {isControlled ? null : (
            <DialogTrigger
              className={buttonVariants({ variant: trigger?.variant ?? "outline", size: "sm" })}
              aria-label={trigger ? undefined : `${periodNameAccusative} kapat`}
            >
              {trigger?.icon}
              {trigger?.label ?? "Dönemi kapat"}
            </DialogTrigger>
          )}
          {/* No close icon: the first button is Vazgeç, focus starts on the safe choice. */}
          <DialogPopup role="alertdialog" showCloseButton={false}>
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
              <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} disabled={isClosing}>
                Vazgeç
              </Button>
              {/* Enabled only after the current count is shown (AC1, AC2). */}
              <Button
                type="button"
                variant="destructive"
                onClick={handleClose}
                disabled={summary === null}
                loading={isClosing}
                loadingText="Kapatılıyor…"
              >
                Kapat
              </Button>
            </DialogFooter>
          </DialogPopup>
        </Dialog>
      )}
      {outcome && (
        <StatusMessage
          as="div"
          variant={outcome.kind === "warning" ? "warning" : "success"}
        >
          <p>
            {outcome.text}
          </p>
          {outcome.steps.length > 0 && (
            <ul className="list-disc pl-5">
              {outcome.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          )}
        </StatusMessage>
      )}
    </div>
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
