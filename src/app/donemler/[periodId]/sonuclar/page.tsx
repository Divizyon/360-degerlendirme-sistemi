import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getResultsPageData } from "@/features/results/data";
import { requireNonDirector } from "@/features/period/director-gate";
import type { SearchParams } from "@/features/period/period-list-filters";
import { getInventoryResultsPageData } from "@/features/results/inventory-results-data";
import { InventoryResultsView } from "@/features/results/inventory-results-view";
import { readFocusParticipantId, readReturnPath } from "@/features/results/participant-focus";
import { ResultsView } from "@/features/results/results-view";

export const metadata: Metadata = {
  title: "Dönem sonuçları",
};

type PeriodResultsPageProps = {
  params: Promise<{ periodId: string }>;
  searchParams: Promise<SearchParams>;
};

export default function PeriodResultsPage({ params, searchParams }: PeriodResultsPageProps) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      {/* Params, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodResultsContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeriodResultsContent({ params, searchParams }: PeriodResultsPageProps) {
  const [{ periodId }, query] = await Promise.all([params, searchParams]);
  // `?kisi=<katılımcı id>`: yalnız o kişinin sonucu gösterilir.
  const focusParticipantId = readFocusParticipantId(query);
  const returnPath = readReturnPath(query);
  // Soruları setten gelen envanter dönemi ayrı gösterilir (CU-z8r3fecdtp); diğer dönemlerde data null döner.
  // Gizlilik (ADR-0005): bu ekran kişi adı ve puanı gösterir; direktöre veri okunmadan kapanır.
  const access = await requireNonDirector("period_results_page", periodId);
  const inventory = access.ok ? await getInventoryResultsPageData(periodId) : access;
  if (inventory.ok && inventory.data) {
    return <InventoryResultsView data={inventory.data} focusParticipantId={focusParticipantId} returnPath={returnPath} />;
  }
  const result = inventory.ok ? await getResultsPageData(periodId) : inventory;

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

  return <ResultsView data={result.data} focusParticipantId={focusParticipantId} returnPath={returnPath} />;
}
