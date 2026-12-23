import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { LongText } from "@/components/ui-kit/long-text";
import { SaveToBankButton } from "@/features/question-bank/save-to-bank-button";
import { INVALID_ROUTES_WARNING, ROUTE_PROBLEM_MESSAGES } from "@/features/question-routing/messages";
import { RouteEditor } from "@/features/question-routing/route-editor";
import {
  invalidOptionsOf,
  routeSummary,
  routeTargets,
  toLabelledRoutingQuestions,
} from "@/features/question-routing/route-targets";
import { findInvalidRoutes } from "@/features/question-routing/routing-rules";

import type { QuestionView, SelectOption } from "./load-questions";
import { QuestionActions } from "./question-actions";
import {
  CANNOT_EVALUATE_LABEL,
  OPEN_ENDED_MAX_LENGTH,
  QUESTION_TYPE_LABELS,
  RELATION_LABELS,
} from "./schemas";

type QuestionListProps = {
  periodId: string;
  questions: QuestionView[];
  /** Active competencies, for the edit form. */
  competencies: SelectOption[];
  /** False for an active or closed period: no edit or remove (US 1.2.7 AC3). */
  canEdit: boolean;
};

/**
 * The period's questions with type, competency and relations (US 1.2.1 AC6).
 * In a draft period each question can be edited or removed (US 1.2.7).
 * Multiple choice options show their routing rule; invalid rules are marked
 * and in a draft period the rules can be edited (US 1.2.2 AC1, AC5).
 */
export function QuestionList({ periodId, questions, competencies, canEdit }: QuestionListProps) {
  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground">Bu dönemde henüz soru yok.</p>;
  }

  const routing = toLabelledRoutingQuestions(questions);
  const invalidRoutes = findInvalidRoutes(routing);

  return (
    <>
      {invalidRoutes.length > 0 && (
        <StatusMessage variant="error">
          {INVALID_ROUTES_WARNING}
        </StatusMessage>
      )}
      <ol className="flex flex-col gap-3">
        {questions.map((question, index) => {
          const invalidOptions = invalidOptionsOf(invalidRoutes, question.id);
          const source = routing.find((candidate) => candidate.id === question.id);
          // true_false exists in the database but is not offered in the form.
          const typeLabel =
            question.questionType === "true_false"
              ? "Doğru / yanlış"
              : QUESTION_TYPE_LABELS[question.questionType];

          const details = (
            <Card>
              <CardHeader>
                <CardTitle>
                  {/* Shown as 1..n: removing a question leaves a gap in position. */}
                  <LongText text={`${index + 1}. ${question.body}`} />
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 wrap-anywhere">
                  <dt className="text-muted-foreground">Tür</dt>
                  <dd>{typeLabel}</dd>
                  <dt className="text-muted-foreground">Yetkinlik</dt>
                  <dd>{question.competencyName}</dd>
                  <dt className="text-muted-foreground">İlişkiler</dt>
                  <dd>{question.relations.map((relation) => RELATION_LABELS[relation]).join(", ")}</dd>
                </dl>

                {question.questionType === "multiple_choice" && (
                  <ul className="list-disc pl-5 wrap-anywhere">
                    {question.options.map((option) => {
                      const summary = routeSummary(routing, option);
                      const problem = invalidOptions.get(option.id);
                      return (
                        <li key={option.id}>
                          {option.label}
                          {summary && <span className="text-muted-foreground"> → {summary}</span>}
                          {problem && (
                            <StatusMessage as="span" variant="error" className="flex">{ROUTE_PROBLEM_MESSAGES[problem]}</StatusMessage>
                          )}
                        </li>
                      );
                    })}
                    <li className="text-muted-foreground">{CANNOT_EVALUATE_LABEL} (sistem ekler)</li>
                  </ul>
                )}

                {/* US 1.2.2 AC1: rules are edited only in a draft period. */}
                {canEdit && question.questionType === "multiple_choice" && source && (
                  <RouteEditor
                    periodId={periodId}
                    questionId={question.id}
                    options={question.options}
                    targets={routeTargets(routing, source)}
                    invalidOptions={invalidOptions}
                  />
                )}

                {question.questionType === "scale" && (
                  <p className="text-muted-foreground">1–5 · {CANNOT_EVALUATE_LABEL}</p>
                )}

                {question.questionType === "open_ended" && (
                  <p className="text-muted-foreground">
                    Cevap {OPEN_ENDED_MAX_LENGTH} karakter veya daha az
                  </p>
                )}

                {/* US 1.2.4 AC1: any period's question can be saved to the bank.
                    The bank needs a competency; inventory set questions have none. */}
                {question.competencyId !== null && <SaveToBankButton periodQuestionId={question.id} />}
              </CardContent>
            </Card>
          );

          return (
            <li key={question.id}>
              {/* AC3: no edit or remove buttons outside a draft period. */}
              {canEdit ? (
                <QuestionActions periodId={periodId} question={question} competencies={competencies}>
                  {details}
                </QuestionActions>
              ) : (
                details
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
