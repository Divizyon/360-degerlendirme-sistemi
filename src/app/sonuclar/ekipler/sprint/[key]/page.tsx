import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { INVENTORY_ITERATION_PARAM, parsePositiveId } from "@/features/inventory-results/results-mode";
import { getSprintDetail } from "@/features/sprint-detail/data";
import { sampleSprintDetail } from "@/features/sprint-detail/sample";
import { BACK_LINK_LABEL, SprintDetailView } from "@/features/sprint-detail/sprint-detail-view";
import { getTeamResultsPageData } from "@/features/team-results/data";
import { SAMPLE_SPRINT_KEY_PREFIX } from "@/features/team-results/results-overview";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Sprint detayı",
};

const RESULTS_PATH = "/sonuclar/ekipler";

type PageProps = {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Sprint detayı (088): /sonuclar/ekipler/sprint/<key>. key, gerçek sprint için sayısal sprint kimliği (?iterasyon=
 * isteğe bağlı), örnek veri için "ornek-<slug>"tır; ikisi de değilse sayfa yoktur (notFound).
 */
export default function SprintDetailPage({ params, searchParams }: PageProps) {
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
        <SprintDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ErrorCard({ message, backHref }: { message: string; backHref: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <StatusMessage variant="error">{message}</StatusMessage>
        <Link href={backHref} className="w-fit text-sm font-semibold text-[var(--accent-text)] hover:underline">
          {BACK_LINK_LABEL}
        </Link>
      </CardContent>
    </Card>
  );
}

async function SprintDetailContent({ params, searchParams }: PageProps) {
  // İstek anında okunan veri (oturum, saat): cacheComponents ön-render'ında hata sayılmasın diye önce gerçek istek.
  await connection();
  const [{ key }, query] = await Promise.all([params, searchParams]);
  const iterationId = parsePositiveId(query[INVENTORY_ITERATION_PARAM]);
  const backHref = iterationId === null ? RESULTS_PATH : `${RESULTS_PATH}?${INVENTORY_ITERATION_PARAM}=${iterationId}`;

  if (key.startsWith(SAMPLE_SPRINT_KEY_PREFIX)) {
    // Örnek sayfa veritabanı okumaz; yine de Sonuçlar sayfasıyla aynı izin (participant_results:read) istenir ve ret
    // audit_log'a yazılır.
    const auth = await requirePermission("participant_results", "read", {
      audit: { resource: "sprint_detail_page" },
    });
    if (!auth.ok) return <ErrorCard message={auth.message} backHref={backHref} />;
    const model = sampleSprintDetail(key);
    if (model === null) notFound();
    return <SprintDetailView model={model} />;
  }

  const sprintId = parsePositiveId(key);
  if (sprintId === null) notFound();

  // İzin kontrolü (participant_results:read, ret audit_log'a) getSprintDetail'in ilk adımıdır; okumalar ondan sonra.
  // Sonuçlar özetinin verisi sonuçlar sayfasının okumasıyla gelir; feature'lar birbirinin veri dosyasını içe aktarmadığı
  // için (AGENTS.md) okuma fonksiyonunu sayfa verir.
  const result = await getSprintDetail(sprintId, iterationId, getTeamResultsPageData);
  if (!result.ok) return <ErrorCard message={result.message} backHref={backHref} />;
  return <SprintDetailView model={result.data} />;
}
