import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getPersonDetail } from "@/features/sprint-people/data";
import { parseAnswerFilters } from "@/features/sprint-people/person-answer-filters";
import { PersonDetailView } from "@/features/sprint-people/person-detail-view";
import {
  parsePersonTab,
  PERSON_EVALUATION_PARAM,
  PERSON_TAB_PARAM,
} from "@/features/sprint-people/person-view-state";
import { parseSprintParam } from "@/features/team-results/load-team-results";

export const metadata: Metadata = {
  title: "Kişi · Sonuçlar",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SprintPersonPage(props: PageProps<"/sonuclar/ekipler/kisi/[id]">) {
  return (
    <div className="flex w-full flex-col gap-6">
      {/* Oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <SprintPersonContent {...props} />
      </Suspense>
    </div>
  );
}

async function SprintPersonContent({ params, searchParams }: PageProps<"/sonuclar/ekipler/kisi/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const sprintId = parseSprintParam(query.sprint);
  // Sonuçlar'da seçili ekip; yalnız geri dönüş bağlantısı için (Efe, 22 Ara).
  const teamId = parseSprintParam(query.ekip);
  if (!UUID_PATTERN.test(id) || sprintId === null) notFound();

  // Rol kontrolü (yalnız program ekibi) getPersonDetail içinde, sunucuda yapılır.
  // Sekme ve değerlendirme URL'den: yanıtlar yalnız "Sorular ve cevaplar" sekmesinde okunur.
  const result = await getPersonDetail(id.toLowerCase(), sprintId, {
    tab: parsePersonTab(query[PERSON_TAB_PARAM]),
    evaluation: query[PERSON_EVALUATION_PARAM],
  });
  if (!result.ok && "notFound" in result) notFound();
  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }
  return <PersonDetailView detail={result.data} sprintId={sprintId} teamId={teamId} filters={parseAnswerFilters(query)} />;
}
