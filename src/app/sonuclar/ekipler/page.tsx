import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { deleteProgramLevelAction, saveProgramLevelAction } from "@/features/program-levels/actions";
import { getProgramLevelsPageData } from "@/features/program-levels/data";
import { selectProgramLevelRow } from "@/features/program-levels/load-program-levels";
import { ProgramLevelCard } from "@/features/program-levels/program-level-card";
import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { getTeamResultsPageData } from "@/features/team-results/data";
import { findSelectedTeam, parseSprintParam } from "@/features/team-results/load-team-results";
import {
  ROUND_PARAM,
  SPRINT_PARAM,
  TEAM_PARAM,
  TeamResultsView,
} from "@/features/team-results/team-results-view";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Program ve ekip sonuçları",
};

export default function TeamResultsPage({ searchParams }: PageProps<"/sonuclar/ekipler">) {
  return (
    <div className="flex w-full flex-col gap-6">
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
  const teamParam = parseSprintParam(params[TEAM_PARAM]);
  const roundParam = parseSprintParam(params[ROUND_PARAM]);
  const selectedTeam = findSelectedTeam(result.data.teams, teamParam, roundParam);
  const canReadProgramLevels =
    role.status === "ok" && (role.role === "direktor" || role.role === "program_ekibi");

  const programLevelsResult =
    canReadProgramLevels && result.data.selectedSprint !== null
      ? await getProgramLevelsPageData()
      : null;

  const programLevelRow = programLevelsResult?.ok
    ? selectProgramLevelRow(
        programLevelsResult.data.periods,
        result.data.teams.map((team) => team.periodId),
        audience === "program" ? selectedTeam?.periodId : undefined,
      )
    : null;

  const programLevelCard = programLevelRow ? (
    <ProgramLevelCard
      key={programLevelRow.periodId}
      row={programLevelRow}
      onSave={saveProgramLevelAction}
      onDelete={deleteProgramLevelAction}
    />
  ) : undefined;

  return (
    <TeamResultsView
      data={result.data}
      audience={audience}
      teamParam={teamParam}
      roundParam={roundParam}
      programLevel={programLevelCard}
      programLevelLink={
        <Suspense fallback={null}>
          <ProgramLevelNavLink />
        </Suspense>
      }
    />
  );
}
