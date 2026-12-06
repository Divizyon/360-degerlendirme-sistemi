import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SaveToBankButton } from "@/features/question-bank/save-to-bank-button";

import type { QuestionView } from "./load-questions";
import { OptionsEditor } from "./options-editor";
import {
  CANNOT_EVALUATE_LABEL,
  OPEN_ENDED_MAX_LENGTH,
  QUESTION_TYPE_LABELS,
  RELATION_LABELS,
} from "./schemas";

type QuestionListProps = {
  periodId: string;
  questions: QuestionView[];
  canEdit: boolean;
};

/** The period's questions with type, competency and relations (AC6). */
export function QuestionList({ periodId, questions, canEdit }: QuestionListProps) {
  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground">Bu dönemde henüz soru yok.</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {questions.map((question) => {
        // true_false exists in the database but is not offered in the form.
        const typeLabel =
          question.questionType === "true_false"
            ? "Doğru / yanlış"
            : QUESTION_TYPE_LABELS[question.questionType];

        return (
          <li key={question.id}>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {question.position}. {question.body}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  <dt className="text-muted-foreground">Tür</dt>
                  <dd>{typeLabel}</dd>
                  <dt className="text-muted-foreground">Yetkinlik</dt>
                  <dd>{question.competencyName}</dd>
                  <dt className="text-muted-foreground">İlişkiler</dt>
                  <dd>{question.relations.map((relation) => RELATION_LABELS[relation]).join(", ")}</dd>
                </dl>

                {question.questionType === "multiple_choice" && (
                  <div className="flex flex-col gap-2">
                    <ul className="list-disc pl-5">
                      {question.options.map((option) => (
                        <li key={option.id}>{option.label}</li>
                      ))}
                      <li className="text-muted-foreground">{CANNOT_EVALUATE_LABEL} (sistem ekler)</li>
                    </ul>
                    {canEdit && (
                      <OptionsEditor
                        periodId={periodId}
                        questionId={question.id}
                        options={question.options}
                      />
                    )}
                  </div>
                )}

                {question.questionType === "scale" && (
                  <p className="text-muted-foreground">1–5 · {CANNOT_EVALUATE_LABEL}</p>
                )}

                {question.questionType === "open_ended" && (
                  <p className="text-muted-foreground">
                    Cevap {OPEN_ENDED_MAX_LENGTH} karakter veya daha az
                  </p>
                )}

                {/* US 1.2.4 AC1: any period's question can be saved to the bank. */}
                <SaveToBankButton periodQuestionId={question.id} />
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ol>
  );
}
