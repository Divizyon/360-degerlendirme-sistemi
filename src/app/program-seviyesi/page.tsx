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
  title: LEVEL_PAGES.program.title,
};

// Efe (21 Ara): dönem başına elle seviye seçimi kalktı; sayfa programın seviye tanımlarını düzenler.
// Sonuçlar sayfasındaki Program seviyesi kartı seviyeyi sprint genel puanından bu listeye göre hesaplar.
// Efe (22 Ara): kişi bazlı seviyeler ayrı listeden gelir (/program-seviyesi/kisi); başlıktaki buton oraya geçer.
export default function ProgramLevelsPage({ searchParams }: PageProps<"/program-seviyesi">) {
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
        <ProgramLevelsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProgramLevelsContent({ searchParams }: { searchParams: PageProps<"/program-seviyesi">["searchParams"] }) {
  const params = await searchParams;
  return (
    <LevelsPageContent
      scope="program"
      iterationParam={parseIterationParam(params[ITERATION_PARAM])}
      resultsReturn={parseResultsReturn(params)}
    />
  );
}
