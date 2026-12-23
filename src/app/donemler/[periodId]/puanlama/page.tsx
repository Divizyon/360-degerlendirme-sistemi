import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { saveScoringAction } from "@/features/question-scores/actions";
import { getScoringPageData } from "@/features/question-scores/data";
import { QuestionScoringForm } from "@/features/question-scores/question-scoring-form";
import { LinkButton } from "@/components/ui-kit/link-button";
import { PageHeader } from "@/components/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Soru Puanlaması",
};

export default function PeriodScoringPage({ params }: { params: Promise<{ periodId: string }> }) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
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
  await redirectDirector();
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
      <PageHeader
        title={`${period.title ?? "Değerlendirme Dönemi"} · Soru Puanlaması`}
        description={
          editable
            ? undefined
            : "Dönem taslak olmadığı için puanlar değiştirilemez."
        }
        actions={
          // REV25: the type weights page is reachable from here too, not only from the period list.
          <LinkButton href={`/donemler/${period.id}/agirliklar`} arrow>
            Genel puan ağırlıkları
          </LinkButton>
        }
      />

      {/* AC2: saving with missing scores is allowed; starting the period is not. */}
      {missingQuestionIds.length > 0 && (
        <StatusMessage variant="warning" className="font-medium">
          {missingQuestionIds.length} sorunun puanı eksik. Dönem bu puanlar tamamlanmadan başlatılamaz.
        </StatusMessage>
      )}

      {questions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bu dönemde puanlanacak soru yok.</p>
      ) : (
        <QuestionScoringForm
          questions={questions}
          editable={editable}
          // The bound action checks session, permission and the draft rule again.
          onSave={saveScoringAction.bind(null, period.id)}
        />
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
