import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { MyPeriodResultsView } from "@/features/results/my-period-results-view";
import { MyOverallScore } from "@/features/results/my-overall-score";
import { getMyPeriodScoresData } from "@/features/results/my-period-scores-data";
import { MyQuestionDetails } from "@/features/results/my-question-details";
import { MyTypeScores } from "@/features/results/my-type-scores";
import { getMyPeriodResultsData } from "@/features/results/my-results-data";

export const metadata: Metadata = {
  title: "Dönem Sonuçlarım",
};

export default function MyPeriodResultsPage({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Params, session, and database queries run per request behind Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <Card>
            <CardContent>
              <p role="status" className="text-sm text-muted-foreground">
                Yükleniyor…
              </p>
            </CardContent>
          </Card>
        }
      >
        <MyPeriodResultsContent params={params} />
      </Suspense>
    </div>
  );
}

async function MyPeriodResultsContent({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  const { periodId } = await params;
  const result = await getMyPeriodResultsData(periodId);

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

  // US 3.3.1: overall score (AC5) and question detail (AC1); US 3.3.2: type scores. If this extra data
  // fails, the rest of the page still shows; only these sections show a message.
  const scores = await getMyPeriodScoresData(periodId);

  return (
    <>
      <MyPeriodResultsView
        data={result.data}
        summary={
          scores.ok ? (
            <>
              <MyOverallScore overall={scores.data.overall} breakdown={scores.data.weightBreakdown} />
              <MyTypeScores typeScores={scores.data.typeScores} />
            </>
          ) : (
            <>
              <MyOverallScore errorMessage={scores.message} />
              <MyTypeScores errorMessage={scores.message} />
            </>
          )
        }
      />
      {scores.ok ? (
        <MyQuestionDetails
          details={scores.data.questionDetails}
          competencies={result.data.competencies}
        />
      ) : (
        <MyQuestionDetails errorMessage={scores.message} />
      )}
    </>
  );
}
