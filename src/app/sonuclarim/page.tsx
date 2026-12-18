import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getMyOverallScoresData } from "@/features/results/my-period-scores-data";
import { getMyPeriodResultsData, getMyResultPeriodsData } from "@/features/results/my-results-data";
import { MyResultsListView } from "@/features/results/my-results-list-view";
import { getMyResultNotifications } from "@/features/results/result-notifications-data";

export const metadata: Metadata = {
  title: "Sonuçlarım",
};

export default function MyResultsPage() {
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
        <MyResultsContent />
      </Suspense>
    </div>
  );
}

async function MyResultsContent() {
  const result = await getMyResultPeriodsData();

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

  const latestPeriod = result.data.at(0);
  // Puan, yetkinlik ya da bildirim okunamazsa dönem listesi yine gösterilir; hata sunucu günlüğüne yazılır.
  const [notifications, latestResults, ...overallResults] = await Promise.all([
    getMyResultNotifications(result.data),
    latestPeriod ? getMyPeriodResultsData(latestPeriod.id) : null,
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
      latestResults={latestResults?.ok ? latestResults.data : null}
      notifications={notifications.ok ? notifications.data : []}
    />
  );
}
