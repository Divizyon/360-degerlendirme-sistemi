import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getInventoryResultsPage } from "@/features/baseline-inventory-results/data";
import { InventoryResultsView } from "@/features/baseline-inventory-results/inventory-results-view";
import { parseAnswerFilter, parseInventoryQuery } from "@/features/baseline-inventory-results/params";

export const metadata: Metadata = {
  title: "Başlangıç envanteri sonuçları",
};

export default function BaselineInventoryResultsPage({
  searchParams,
}: PageProps<"/sonuclar/baslangic-envanteri">) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1>Başlangıç envanteri sonuçları</h1>
        <p className="text-[var(--text-secondary)]">
          Katılımcının envanter formuna verdiği cevaplar ve bölüm puanları.
        </p>
      </div>
      {/* URL parameters, the session and the database are read per request, so
          with cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <ResultsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ResultsContent({
  searchParams,
}: {
  searchParams: PageProps<"/sonuclar/baslangic-envanteri">["searchParams"];
}) {
  const params = await searchParams;
  const result = await getInventoryResultsPage(parseInventoryQuery(params));

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return <InventoryResultsView page={result.data} answerFilter={parseAnswerFilter(params)} />;
}
