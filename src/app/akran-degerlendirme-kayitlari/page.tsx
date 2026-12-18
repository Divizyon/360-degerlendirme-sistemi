import { CalendarX, Lock, Send } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cancelAccessRequestAction, requestAccessAction } from "@/features/access-requests/actions";
import { getRequestAccessCardData } from "@/features/access-requests/data";
import { RequestAccessCard } from "@/features/access-requests/request-access-card";
import { getPeerReviewRecordsPageData } from "@/features/peer-review-records/data";
import { PeerReviewRecordsView } from "@/features/peer-review-records/peer-review-records-view";
import { PEER_REVIEW_RECORDS_MESSAGES } from "@/features/peer-review-records/rules";
import { PageHeader } from "@/features/ui-kit/page-header";

export const metadata: Metadata = {
  title: "Akran değerlendirme kayıtları",
};

export default function PeerReviewRecordsPage({ searchParams }: PageProps<"/akran-degerlendirme-kayitlari">) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Akran değerlendirme kayıtları"
        description="Tamamlanmış akran değerlendirmelerinde değerlendiren, değerlendirilen ve soru bazındaki yanıtlar."
      />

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
    // Program ekibi üyesi talep gönderebilir; diğer rollerde düğme pasif kalır.
    const requestCard = await getRequestAccessCardData();
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="flex size-20 items-center justify-center rounded-[var(--radius-card)] bg-[var(--accent-subtle)] text-[var(--accent-text)]">
            <Lock aria-hidden="true" className="size-8" />
          </div>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="text-xl font-semibold text-[var(--text-primary)]">
              Bu kayıtlar özel yetki gerektirir
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">{result.message}</p>
          </div>
          {requestCard ? (
            <RequestAccessCard
              latest={requestCard.latest}
              onRequest={requestAccessAction}
              onCancel={cancelAccessRequestAction}
            />
          ) : (
            <Button type="button" disabled title="Yalnız program ekibi üyeleri yetki isteyebilir">
              <Send aria-hidden="true" className="size-4" />
              Yetki iste
            </Button>
          )}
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
