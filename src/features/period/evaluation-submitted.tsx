import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const NEXT_EVALUATION_LABEL = "Sıradaki değerlendirmeye geç";
export const BACK_TO_TASKS_LABEL = "Değerlendirme görevlerime dön";

/**
 * Where the "Gönderildi" screen's primary button goes: the next waiting
 * evaluation, or the task list when there is none (design-rules v4 §6).
 */
export function submittedNextStep(nextAssignmentId: string | null): {
  href: string;
  label: string;
} {
  return nextAssignmentId
    ? { href: `/degerlendirmeler/${nextAssignmentId}`, label: NEXT_EVALUATION_LABEL }
    : { href: "/degerlendirmelerim", label: BACK_TO_TASKS_LABEL };
}

/** Shown after the rater confirms and sends the evaluation form. */
export function EvaluationSubmitted({
  nextAssignmentId = null,
}: {
  /** The rater's next waiting evaluation; null when there is none. */
  nextAssignmentId?: string | null;
}) {
  const next = submittedNextStep(nextAssignmentId);

  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-start gap-4 py-6">
        <p
          role="status"
          className="flex items-center gap-2 text-base font-semibold text-[var(--status-success-fg)]"
        >
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          <span>Değerlendirmen gönderildi.</span>
        </p>
        <Link href={next.href} className={buttonVariants()}>
          {next.label}
        </Link>
      </CardContent>
    </Card>
  );
}
