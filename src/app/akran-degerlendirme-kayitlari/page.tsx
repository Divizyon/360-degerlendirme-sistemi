import { CalendarX, Lock, Send } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cancelAccessRequestAction, requestAccessAction } from "@/features/access-requests/actions";
import { getRequestAccessCardData, type RequestAccessCardData } from "@/features/access-requests/data";
import { RequestAccessCard } from "@/features/access-requests/request-access-card";
import { getPeerReviewGrantors, getPeerReviewRecordsPageData } from "@/features/peer-review-records/data";
import type { Grantor } from "@/features/peer-review-records/grantors";
import { PeerReviewRecordsView } from "@/features/peer-review-records/peer-review-records-view";
import { PEER_REVIEW_RECORDS_MESSAGES } from "@/features/peer-review-records/rules";
import { PageHeader } from "@/components/ui-kit/page-header";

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
    // Yalnız akran inceleme yetkisi olmayan program ekibi üyesine yetki verebilecek kişiler gösterilir.
    const noAccess = result.message === PEER_REVIEW_RECORDS_MESSAGES.noAccess;
    // Program ekibi üyesi uygulama içinden talep gönderir; diğer rollerde düğme pasif kalır.
    const [grantors, requestCard] = await Promise.all([
      noAccess ? getPeerReviewGrantors() : Promise.resolve([]),
      getRequestAccessCardData(),
    ]);
    return <NoAccessCard message={result.message} grantors={grantors} requestCard={requestCard} />;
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

const MAX_GRANTOR_AVATARS = 4;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr"))
    .join("");
}

function grantorSentence(grantors: Grantor[]): string {
  const names = grantors.map((grantor) => grantor.fullName);
  if (names.length <= 2) return names.join(" ve ");
  return `${names.slice(0, 2).join(", ")} ve ${names.length - 2} kişi daha`;
}

function NoAccessCard({
  message,
  grantors,
  requestCard,
}: {
  message: string;
  grantors: Grantor[];
  requestCard: RequestAccessCardData;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="flex size-20 items-center justify-center rounded-[var(--radius-card)] bg-[var(--accent-subtle)] text-[var(--accent-text)]">
          <Lock aria-hidden="true" className="size-8" />
        </div>
        <div className="flex max-w-md flex-col gap-1.5">
          <h2 className="text-xl font-semibold text-[var(--text-primary)]">Bu kayıtlar özel yetki gerektirir</h2>
          <p className="text-sm text-[var(--text-secondary)]">{message}</p>
        </div>
        {grantors.length > 0 && (
          <div className="inline-flex items-center gap-3.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] px-4 py-3">
            <div className="flex -space-x-2" aria-hidden="true">
              {grantors.slice(0, MAX_GRANTOR_AVATARS).map((grantor) => (
                <span
                  key={grantor.userId}
                  className="flex size-8 items-center justify-center rounded-full border-2 border-[var(--bg-card)] bg-[var(--accent-subtle)] text-xs font-semibold text-[var(--accent-text)]"
                >
                  {initials(grantor.fullName)}
                </span>
              ))}
            </div>
            <p className="text-left text-sm">
              <b className="font-semibold text-[var(--text-primary)]">{grantorSentence(grantors)}</b>
              <br />
              <span className="text-[var(--text-secondary)]">yetki verebilir</span>
            </p>
          </div>
        )}
        {/* "Yetki iste": uygulama içi talep (deg360.request_access); onaylanınca yetki kendiliğinden açılır. */}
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
