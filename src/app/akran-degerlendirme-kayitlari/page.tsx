import { CalendarX, CircleX } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getPeerReviewRecordsPageData } from "@/features/peer-review-records/data";
import { PeerReviewRecordsView } from "@/features/peer-review-records/peer-review-records-view";
import { PEER_REVIEW_RECORDS_MESSAGES } from "@/features/peer-review-records/rules";

export const metadata: Metadata = {
  title: "Akran değerlendirme kayıtları",
};

export default function PeerReviewRecordsPage({ searchParams }: PageProps<"/akran-degerlendirme-kayitlari">) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1>Akran değerlendirme kayıtları</h1>
        <p className="max-w-[65ch] text-[var(--text-secondary)]">
          Tamamlanmış akran değerlendirmelerinde değerlendiren, değerlendirilen ve soru bazındaki yanıtlar. Yalnızca
          akran inceleme yetkisi verilmiş program ekibi üyeleri görür.
        </p>
      </div>

      {/* Adres, oturum ve veritabanı istek anında okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            Yükleniyor…
          </p>
        }
      >
        <PeerReviewRecordsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeerReviewRecordsContent({
  searchParams,
}: Pick<PageProps<"/akran-degerlendirme-kayitlari">, "searchParams">) {
  const { donem } = await searchParams;
  const result = await getPeerReviewRecordsPageData(donem);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <p role="alert" className="flex items-start gap-2 text-sm text-[var(--status-error-fg)]">
            <CircleX className="mt-[0.2em] size-4 shrink-0" aria-hidden="true" />
            <span>{result.message}</span>
          </p>
        </CardContent>
      </Card>
    );
  }

  const { data } = result;
  if (data.kind === "not-found") notFound();
  if (data.kind === "no-periods") {
    return (
      <EmptyState
        icon={<CalendarX />}
        title={PEER_REVIEW_RECORDS_MESSAGES.noPeriods}
        description="Dönem açılıp akran değerlendirmeleri tamamlandıkça kayıtlar burada görünür."
      />
    );
  }

  return <PeerReviewRecordsView periods={data.periods} selectedPeriodId={data.selectedPeriodId} ratees={data.ratees} />;
}
