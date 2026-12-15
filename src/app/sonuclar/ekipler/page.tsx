import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { getTeamResultsPageData } from "@/features/team-results/data";
import { parseSprintParam } from "@/features/team-results/load-team-results";
import { SPRINT_PARAM, TeamResultsView } from "@/features/team-results/team-results-view";

export const metadata: Metadata = {
  title: "Ekip sonuçları",
};

export default function TeamResultsPage({ searchParams }: PageProps<"/sonuclar/ekipler">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Ekip sonuçları</h1>
        <Suspense fallback={null}>
          <ProgramLevelNavLink />
        </Suspense>
      </div>
      {/* URL, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <TeamResultsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TeamResultsContent({ searchParams }: { searchParams: PageProps<"/sonuclar/ekipler">["searchParams"] }) {
  const params = await searchParams;
  const result = await getTeamResultsPageData(parseSprintParam(params[SPRINT_PARAM]));

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <p role="alert" className="text-sm text-destructive">
            {result.message}
          </p>
        </CardContent>
      </Card>
    );
  }

  return <TeamResultsView data={result.data} />;
}
