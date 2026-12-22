import type { Metadata } from "next";
import { Suspense } from "react";

import {
  ITERATION_PARAM,
  LEVEL_PAGES,
  parseIterationParam,
  parseResultsReturn,
} from "@/features/program-levels/level-pages";
import { LevelsPageContent } from "@/features/program-levels/levels-page-content";

export const metadata: Metadata = {
  title: LEVEL_PAGES.person.title,
};

// Efe (22 Ara): kişi seviyesi listesi. Sprint sonuçlarının kişi bazlı yerleri (Kişiler sekmesindeki Seviye
// sütunu, kişi sayfasının üstü ve Puanlar sekmesi) seviyeyi bu listeye göre gösterir. Düzenleme yalnız program
// ekibinde, direktörlük salt okur (izin ve RLS program seviyesiyle aynı).
export default function PersonLevelsPage({ searchParams }: PageProps<"/program-seviyesi/kisi">) {
  return (
    <div className="flex flex-col gap-6">
      {/* Oturum ve veritabanı istek anında okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PersonLevelsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PersonLevelsContent({
  searchParams,
}: {
  searchParams: PageProps<"/program-seviyesi/kisi">["searchParams"];
}) {
  const params = await searchParams;
  return (
    <LevelsPageContent
      scope="person"
      iterationParam={parseIterationParam(params[ITERATION_PARAM])}
      resultsReturn={parseResultsReturn(params)}
    />
  );
}
