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

/** Shown after the rater confirms and sends the evaluation form. */
export function EvaluationSubmitted({
  nextAssignmentId = null,
  back = TASKS_RETURN,
}: {
  /** The rater's next waiting evaluation; null when there is none. */
  nextAssignmentId?: string | null;
  /** The list the form was opened from. */
  back?: FormReturn;
}) {
  const next = submittedNextStep(nextAssignmentId, back);

  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-start gap-4 py-6">
        <StatusMessage variant="success" className="text-base font-semibold">
          Değerlendirmen gönderildi.
        </StatusMessage>
        <Link href={next.href} className={buttonVariants()}>
          {next.label}
        </Link>
      </CardContent>
    </Card>
  );
}
