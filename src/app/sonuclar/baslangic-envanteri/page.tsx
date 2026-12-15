import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getInventoryResultsPage } from "@/features/baseline-inventory-results/data";
import { InventoryResultsView } from "@/features/baseline-inventory-results/inventory-results-view";
import { parseParticipantParam } from "@/features/baseline-inventory-results/params";

export const metadata: Metadata = {
  title: "Başlangıç envanteri sonuçları",
};

export default function BaselineInventoryResultsPage({
  searchParams,
}: PageProps<"/sonuclar/baslangic-envanteri">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-xl font-semibold">Başlangıç envanteri sonuçları</h1>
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
  const result = await getInventoryResultsPage(parseParticipantParam(await searchParams));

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

  return <InventoryResultsView page={result.data} />;
}
