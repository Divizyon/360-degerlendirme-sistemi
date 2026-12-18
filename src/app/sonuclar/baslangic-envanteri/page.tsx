import type { Metadata } from "next";
import { Info } from "lucide-react";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/features/ui-kit/page-header";
import { getInventoryResultsPage } from "@/features/baseline-inventory-results/data";
import { InventoryResultsView } from "@/features/baseline-inventory-results/inventory-results-view";
import { parseAnswerFilter, parseInventoryQuery } from "@/features/baseline-inventory-results/params";

const INFO =
  "Listede başlangıç envanteri aktarılmış katılımcılar var. Sonuçlar katılımcının kendi cevaplarından hesaplanır.";

export const metadata: Metadata = {
  title: "Başlangıç envanteri sonuçları",
};

export default function BaselineInventoryResultsPage({
  searchParams,
}: PageProps<"/sonuclar/baslangic-envanteri">) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title={
          <>
            Başlangıç envanteri sonuçları
            <span
              title={INFO}
              aria-label={INFO}
              className="ml-2 inline-flex align-middle text-[var(--text-secondary)]"
            >
              <Info aria-hidden="true" className="size-4" />
            </span>
          </>
        }
        description="Katılımcının programa başlarken doldurduğu envanterden çıkan başlangıç profili."
      />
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
