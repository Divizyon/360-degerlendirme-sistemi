// US 3.3.1 AC1 – question (criterion) detail of each competency. A native
// <details>/<summary> opens it: works with keyboard and screen readers and
// needs no JavaScript. A hidden score shows "Yeterli yanıt yok", never a number.
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { formatScore, RELATIONS } from "./calculate-results";
import { RELATION_LABELS } from "./load-results";
import type { MyCompetencyQuestionDetails, MyQuestionCell } from "./my-period-scores";

type CompetencyName = { id: string; name: string };

type MyQuestionDetailsProps =
  | {
      details: readonly MyCompetencyQuestionDetails[];
      /** Competency names and order from the period view. */
      competencies: readonly CompetencyName[];
      errorMessage?: undefined;
    }
  | { details?: undefined; competencies?: undefined; errorMessage: string };

const UNKNOWN_COMPETENCY = "Yetkinlik";

export function MyQuestionDetails({ details, competencies, errorMessage }: MyQuestionDetailsProps) {
  return (
    <section aria-labelledby="question-details-heading" className="flex flex-col gap-3">
      <h2 id="question-details-heading" className="text-lg font-semibold">
        Ölçüt detayı
      </h2>
      {errorMessage !== undefined ? (
        <StatusMessage variant="error">
          {errorMessage}
        </StatusMessage>
      ) : details.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{SYSTEM_MESSAGES.noEvaluation}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {orderByCompetency(details, competencies).map(({ detail, name }) => (
            <details
              key={detail.competencyId}
              className="rounded-[var(--radius-card)] border border-[var(--border-default)]"
            >
              <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]">
                {name}
              </summary>
              <div className="px-4 pb-4">
                <Table>
                  <TableCaption className="sr-only">{name} ölçüt puanları</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Ölçüt</TableHead>
                      {RELATIONS.map((relation) => (
                        <TableHead key={relation} scope="col">
                          {RELATION_LABELS[relation]} (1–5)
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.questions.map((question) => (
                      <TableRow key={question.questionId} className="h-auto align-top">
                        <TableHead scope="row" className="h-auto whitespace-normal py-3 font-medium">
                          {question.text.trim() === "" ? "—" : question.text}
                        </TableHead>
                        {question.cells.map((cell) => (
                          <TableCell key={cell.relation}>
                            <QuestionScore cell={cell} />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

function QuestionScore({ cell }: { cell: MyQuestionCell }) {
  if (cell.status === "scored") {
    return <span className="font-semibold tabular-nums">{formatScore(cell.score)}</span>;
  }
  return (
    <span className="text-sm text-[var(--text-secondary)]">
      {cell.status === "hidden" ? SYSTEM_MESSAGES.insufficientResponses : SYSTEM_MESSAGES.noEvaluation}
    </span>
  );
}

/** Competencies in the period view's order; ones not in the view come last. */
function orderByCompetency(
  details: readonly MyCompetencyQuestionDetails[],
  competencies: readonly CompetencyName[],
) {
  const order = new Map(competencies.map((competency, index) => [competency.id, index]));
  const names = new Map(competencies.map((competency) => [competency.id, competency.name]));
  return details
    .map((detail) => ({ detail, name: names.get(detail.competencyId) ?? UNKNOWN_COMPETENCY }))
    .toSorted(
      (a, b) =>
        (order.get(a.detail.competencyId) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.detail.competencyId) ?? Number.MAX_SAFE_INTEGER),
    );
}
