import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { saveScoringAction } from "@/features/question-scores/actions";
import { getScoringPageData } from "@/features/question-scores/data";
import { QuestionScoringForm } from "@/features/question-scores/question-scoring-form";

export const metadata: Metadata = {
  title: "Soru puanlaması",
};

export default function PeriodScoringPage({ params }: { params: Promise<{ periodId: string }> }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      {/* Params, session and database are read per request, so with
          cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodScoringContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodScoringContent({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  const result = await getScoringPageData(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </CardContent>
      </Card>
    );
  }

  const { period, editable, questions, missingQuestionIds, openEndedCount } = result.data;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{period.title ?? "Değerlendirme dönemi"} · Soru puanlaması</h1>
        {!editable && (
          <p className="text-sm text-muted-foreground">
            Dönem taslak olmadığı için puanlar ve soru ağırlıkları değiştirilemez.
          </p>
        )}
      </div>

      {/* AC2: saving with missing scores is allowed; starting the period is not. */}
      {missingQuestionIds.length > 0 && (
        <StatusMessage variant="warning" className="font-medium">
          {missingQuestionIds.length} sorunun puanı eksik. Dönem bu puanlar tamamlanmadan başlatılamaz.
        </StatusMessage>
      )}

      {questions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bu dönemde puanlanacak soru yok.</p>
      ) : (
        questions.map((question) => (
          <QuestionScoringForm
            key={question.id}
            questionId={question.id}
            questionType={question.questionType}
            title={`${question.position}. ${question.body}`}
            weight={question.weight}
            options={question.options}
            editable={editable}
            // The bound action checks session, permission and the draft rule again.
            onSave={saveScoringAction.bind(null, period.id, question.id)}
          />
        ))
      )}

      {/* AC3: open ended answers are not scored. */}
      {openEndedCount > 0 && (
        <p className="text-sm text-muted-foreground">
          {openEndedCount} açık uçlu soru puanlanmaz ve sonuç hesabına girmez.
        </p>
      )}
    </>
  );
}
