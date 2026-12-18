import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { getTeamResultsPageData } from "@/features/team-results/data";
import { parseSprintParam } from "@/features/team-results/load-team-results";
import { SPRINT_PARAM, TEAM_PARAM, TeamResultsView } from "@/features/team-results/team-results-view";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Ekip sonuçları",
};

export default function TeamResultsPage({ searchParams }: PageProps<"/sonuclar/ekipler">) {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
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
  // İstek anında okunan veri: getCurrentRole rol süresi için saati (new Date()) okur; cacheComponents
  // ön-render sırasında bunu hata sayar, bu yüzden önce gerçek isteği bekle.
  await connection();
  const params = await searchParams;
  const [result, role] = await Promise.all([
    getTeamResultsPageData(parseSprintParam(params[SPRINT_PARAM])),
    getCurrentRole(),
  ]);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  // Rol yalnız düzeni seçer (prototip PAGES.dir); erişim kontrolü data.ts'deki izin kontrolündedir.
  const audience = role.status === "ok" && role.role === "direktor" ? "director" : "program";
  return (
    <TeamResultsView
      data={result.data}
      audience={audience}
      teamParam={parseSprintParam(params[TEAM_PARAM])}
      programLevel={
        <Suspense fallback={null}>
          <ProgramLevelNavLink />
        </Suspense>
      }
    />
  );
}
