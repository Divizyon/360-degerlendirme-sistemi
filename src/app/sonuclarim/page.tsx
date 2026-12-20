import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { RESULT_MESSAGES } from "@/features/results/messages";
import { MyOverallScore } from "@/features/results/my-overall-score";
import { MyPeriodResultsBody } from "@/features/results/my-period-results-view";
import { getMyOverallScoresData, getMyScoreSummaryData } from "@/features/results/my-period-scores-data";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "@/features/results/my-results-data";
import { MyResultsListView } from "@/features/results/my-results-list-view";
import { MY_RESULTS_PERIOD_PARAM, selectMyResultsPeriod } from "@/features/results/my-results-period-param";
import { MyTypeScores } from "@/features/results/my-type-scores";
import { getMyResultNotifications } from "@/features/results/result-notifications-data";
import { getMentorResultsData } from "@/features/mentor-results/data";
import { parseMentorPeriodParam } from "@/features/mentor-results/load-mentor-results";
import { MentorResultsView } from "@/features/mentor-results/mentor-results-view";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Sonuçlarım",
};

export default function MyResultsPage({ searchParams }: PageProps<"/sonuclarim">) {
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Per-request session and database queries stream inside Suspense under cacheComponents. */}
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
        <MyResultsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyResultsContent({ searchParams }: { searchParams: PageProps<"/sonuclarim">["searchParams"] }) {
  // Mentorun Sonuçlarım ekranı ayrıdır (prototip PAGES.msonuc): üyelerin mentora yaptığı anonim değerlendirme.
  // getCurrentRole saati okur; cacheComponents altında önce gerçek isteği bekle.
  await connection();
  const role = await getCurrentRole();
  if (role.status === "ok" && role.role === "mentor") {
    return <MentorResultsContent searchParams={searchParams} />;
  }

  const [result, params] = await Promise.all([getMyResultPeriodsData(), searchParams]);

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

  // Only one of the user's own published periods can be selected (otherwise the newest).
  const selected = selectMyResultsPeriod(result.data, params[MY_RESULTS_PERIOD_PARAM]);
  // Puan, yetkinlik ya da bildirim okunamazsa dönem listesi yine gösterilir; hata sunucu günlüğüne yazılır.
  const [notifications, selectedResults, selectedScores, ...overallResults] = await Promise.all([
    getMyResultNotifications(result.data),
    selected ? getMyPeriodResultsData(selected.id) : null,
    selected ? getMyScoreSummaryData(selected.id) : null,
    ...result.data.map((period) => getMyOverallScoresData(period.id)),
  ]);
  const scores = new Map(
    result.data.flatMap((period, index) => {
      const overall = overallResults[index];
      return overall.ok ? [[period.id, overall.data] as const] : [];
    }),
  );

  return (
    <MyResultsListView
      periods={result.data}
      scores={scores}
      selectedPeriodId={selected?.id ?? null}
      selectedContent={
        selected && selectedResults ? (
          selectedResults.ok ? (
            <div className="flex flex-col gap-3">
              <MyPeriodResultsBody
                data={selectedResults.data}
                summary={
                  selectedScores?.ok ? (
                    <>
                      <MyOverallScore
                        overall={selectedScores.data.overall}
                        breakdown={selectedScores.data.weightBreakdown}
                      />
                      <MyTypeScores typeScores={selectedScores.data.typeScores} />
                    </>
                  ) : (
                    <MyOverallScore
                      errorMessage={
                        selectedScores && !selectedScores.ok ? selectedScores.message : RESULT_MESSAGES.loadFailed
                      }
                    />
                  )
                }
              />
              <Link
                href={`/sonuclarim/${selected.id}`}
                className="w-fit text-sm font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline"
              >
                Soru bazında ayrıntılar
              </Link>
            </div>
          ) : (
            <Card>
              <CardContent>
                <StatusMessage variant="error">{selectedResults.message}</StatusMessage>
              </CardContent>
            </Card>
          )
        ) : null
      }
      latestResults={selectedResults?.ok ? selectedResults.data : null}
      notifications={notifications.ok ? notifications.data : []}
    />
  );
}

async function MentorResultsContent({ searchParams }: { searchParams: PageProps<"/sonuclarim">["searchParams"] }) {
  const params = await searchParams;
  const result = await getMentorResultsData(parseMentorPeriodParam(params.donem));
  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }
  return <MentorResultsView data={result.data} />;
}
