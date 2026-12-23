import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "@/components/ui-kit/back-link";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { resultsModeHref } from "@/features/inventory-results/results-mode";
import { getTeamDetail } from "@/features/sprint-detail/data";
import { parseTeamDetailTarget } from "@/features/sprint-detail/routes";
import { BACK_LINK_LABEL, TeamDetailView } from "@/features/sprint-detail/sprint-detail-view";
import { getTeamResultsPageData } from "@/features/team-results/data";

export const metadata: Metadata = {
  title: "Ekip detayı",
};

type PageProps = {
  params: Promise<{ key: string; teamId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Ekip detayı (088; sprint + ekip): /sonuclar/ekipler/sprint/<sprintId>/ekip/<teamId>?iterasyon=<id>. Sprint ya da ekip
 * sayısal değilse, ya da bu sprintte bu ekibin yayımlanmış sonucu yoksa sayfa yoktur (notFound).
 */
export default function TeamDetailPage({ params, searchParams }: PageProps) {
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Adres, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <TeamDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ErrorCard({ message, backHref }: { message: string; backHref: string }) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={backHref}>{BACK_LINK_LABEL}</BackLink>
      <Card>
        <CardContent>
          <StatusMessage variant="error">{message}</StatusMessage>
        </CardContent>
      </Card>
    </div>
  );
}

async function TeamDetailContent({ params, searchParams }: PageProps) {
  // İstek anında okunan veri (oturum, saat): cacheComponents ön-render'ında hata sayılmasın diye önce gerçek istek.
  await connection();
  const [{ key, teamId }, query] = await Promise.all([params, searchParams]);
  const target = parseTeamDetailTarget(key, teamId, query);
  if (target === null) notFound();

  // İzin kontrolü (participant_results:read, ret audit_log'a) getTeamDetail'in ilk adımıdır; okumalar ondan sonra.
  // Sonuçlar özetinin verisi sonuçlar sayfasının okumasıyla gelir; feature'lar birbirinin veri dosyasını içe aktarmadığı
  // için (AGENTS.md) okuma fonksiyonunu sayfa verir.
  const result = await getTeamDetail(target, getTeamResultsPageData);
  if (!result.ok) {
    if (result.notFound) notFound();
    return <ErrorCard message={result.message} backHref={resultsModeHref("sprint", { iterationId: target.iterationId })} />;
  }
  return <TeamDetailView model={result.data} />;
}
