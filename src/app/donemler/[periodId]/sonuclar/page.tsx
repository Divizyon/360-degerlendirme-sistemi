import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { getResultsPageData } from "@/features/results/data";
import { ResultsView } from "@/features/results/results-view";

export const metadata: Metadata = {
  title: "Dönem sonuçları",
};

export default function PeriodResultsPage({ params }: { params: Promise<{ periodId: string }> }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      {/* Params, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodResultsContent params={params} />
      </Suspense>
    </div>
  );
}

async function PeriodResultsContent({ params }: { params: Promise<{ periodId: string }> }) {
  const { periodId } = await params;
  const result = await getResultsPageData(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <p role="alert" className="text-sm text-destructive">
            {result.message}
          </p>
        </CardContent>
      </Card>
    );
  }

  return <ResultsView data={result.data} />;
}
