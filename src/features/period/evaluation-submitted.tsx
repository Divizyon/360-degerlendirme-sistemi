import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { evaluationFormHref, TASKS_RETURN, type FormReturn } from "@/features/evaluation/form-return";

export const NEXT_EVALUATION_LABEL = "Sıradaki değerlendirmeye geç";

/**
 * Where the "Gönderildi" screen's primary button goes: the next waiting
 * evaluation, or the list the form was opened from when there is none (design-rules v4 §6).
 */
export function submittedNextStep(
  nextAssignmentId: string | null,
  back: FormReturn = TASKS_RETURN,
): FormReturn {
  return nextAssignmentId
    ? {
        href: evaluationFormHref(nextAssignmentId, back.href === TASKS_RETURN.href ? null : back.href),
        label: NEXT_EVALUATION_LABEL,
      }
    : back;
}

/** "Gönderildi, 2 form kaldı"; the count is left out when it could not be read. */
export function submittedMessage(remainingCount: number | null): string {
  if (remainingCount === null) return "Değerlendirmen gönderildi.";
  return remainingCount > 0 ? `Gönderildi, ${remainingCount} form kaldı` : "Gönderildi, bekleyen formun kalmadı";
}

/** Shown after the rater confirms and sends the evaluation form. */
export function EvaluationSubmitted({
  nextAssignmentId = null,
  remainingCount = null,
  back = TASKS_RETURN,
}: {
  /** The rater's next waiting evaluation; null when there is none. */
  nextAssignmentId?: string | null;
  /** Evaluations the rater can still fill in; null when unknown. */
  remainingCount?: number | null;
  /** The list the form was opened from. */
  back?: FormReturn;
}) {
  const next = submittedNextStep(nextAssignmentId, back);

  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-start gap-4 py-6">
        <StatusMessage variant="success" className="text-base font-semibold">
          {submittedMessage(remainingCount)}
        </StatusMessage>
        {remainingCount !== null ? (
          <p className="text-[var(--text-secondary)]">
            Değerlendirmen kaydedildi.{remainingCount === 0 ? " Sonuçlar yayımlanınca bildirim gelecek." : ""}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Link href={next.href} className={buttonVariants()}>
            {next.label}
          </Link>
          {nextAssignmentId ? (
            <Link href={back.href} className={buttonVariants({ variant: "ghost" })}>
              Listeye dön
            </Link>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
