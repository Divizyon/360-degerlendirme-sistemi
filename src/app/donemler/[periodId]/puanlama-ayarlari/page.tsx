import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getScoringSettingsPageData } from "@/features/scoring-settings/data";
import { ScoringSettingsView } from "@/features/scoring-settings/scoring-settings-view";

export const metadata: Metadata = {
  title: "Puanlama ayarları",
};

export default function PeriodScoringSettingsPage({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      {/* Params, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodScoringSettingsContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodScoringSettingsContent({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  const { periodId } = await params;
  const result = await getScoringSettingsPageData(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return <ScoringSettingsView period={result.data.period} />;
}
