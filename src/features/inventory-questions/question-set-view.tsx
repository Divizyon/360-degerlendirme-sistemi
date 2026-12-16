// A locked inventory question set, read-only (CU-z8r3fece71 AC9). Server Component.
import { Card, CardContent } from "@/components/ui/card";

import { ANSWER_KIND_LABELS, type QuestionInput } from "./schemas";

export function QuestionSetView({ questions }: { questions: QuestionInput[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {questions.map((question, index) => (
        <li key={question.body}>
          <Card>
            <CardContent className="flex flex-col gap-2">
              <p className="text-sm text-[var(--text-secondary)]">
                {question.section} · {ANSWER_KIND_LABELS[question.kind]}
              </p>
              <p className="font-semibold whitespace-pre-line">
                {index + 1}. {question.body}
              </p>
              {question.kind !== "open_ended" && (
                <ul className="list-disc pl-5">
                  {question.options.map((option) => (
                    <li key={option.label}>
                      {option.label}
                      {option.score && (
                        <span className="text-[var(--text-secondary)]"> ({option.score} puan)</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </li>
      ))}
    </ol>
  );
}
