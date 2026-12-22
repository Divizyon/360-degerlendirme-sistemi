import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getInventoryResults, getResultScope } from "@/features/inventory-results/data";
import { InventoryPersonDetail } from "@/features/inventory-results/inventory-person-detail";
import { InventoryResultsView } from "@/features/inventory-results/inventory-results-view";
import {
  INVENTORY_ITERATION_PARAM,
  inventorySprintHref,
  parseInventoryIteration,
  parsePositiveId,
  parseResultsMode,
  resultsModeHref,
  resolveSprint,
  RESULTS_MODE_PARAM,
  RESULTS_SPRINT_PARAM,
} from "@/features/inventory-results/results-mode";
import { ResultsModeSwitch } from "@/features/inventory-results/results-mode-switch";
import { IterationLevelCard } from "@/features/program-levels/iteration-level-card";
import { listIterationLevelsForCard } from "@/features/program-levels/iteration-levels-data";
import { levelPageHref } from "@/features/program-levels/level-pages";
import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { getSprintPeople } from "@/features/sprint-people/data";
import { SprintPeopleCard } from "@/features/sprint-people/sprint-people-card";
import { getTeamResultsPageData } from "@/features/team-results/data";
import { parseSprintParam } from "@/features/team-results/load-team-results";
import {
  parseTeamResultsTab,
  PEOPLE_TAB,
  SPRINT_PARAM,
  TAB_PARAM,
  teamResultsHref,
  TeamResultsView,
} from "@/features/team-results/team-results-view";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Sonuçlar",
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

  // Efe (22 Ara): en üstte ortak bar: "Sprint sonuçları" | "Envanter sonuçları" ve iki görünümü birlikte etkileyen
  // Dönem → Sprint seçicileri (?iterasyon= ve ?sprint= ortak, görünüm değişince korunur). Envanter görünümü sprint sonuç
  // verisini okumaz; rol ve kişi listesi kuralı getInventoryResults içinde (kişi listesi yalnız program ekibine).
  const sprintParam = parsePositiveId(params[RESULTS_SPRINT_PARAM]);
  const iterationParam = parseInventoryIteration(params[INVENTORY_ITERATION_PARAM]);
  if (parseResultsMode(params[RESULTS_MODE_PARAM]) === "envanter") {
    // Kişi ayrıntısı (eski Başlangıç envanteri sonuçları sayfası): ?katilimci= ile; yalnız program ekibi (responses:read).
    if (params.katilimci !== undefined) {
      const scope = await getResultScope();
      const sprint = resolveSprint(scope.sprints, { sprintId: sprintParam, iterationId: null, mode: "envanter" });
      const iterationId = sprint?.iterationId ?? iterationParam;
      return (
        <InventoryPersonDetail
          params={params}
          backHref={inventorySprintHref(sprint?.id ?? null, iterationId)}
          modeSwitch={
            <ResultsModeSwitch
              current="envanter"
              iterations={scope.iterations}
              sprints={scope.sprints}
              sprintId={sprint?.id ?? null}
              iterationId={iterationId}
            />
          }
        />
      );
    }
    const inventory = await getInventoryResults({ sprintId: sprintParam, iterationId: iterationParam });
    const modeSwitch = (
      <ResultsModeSwitch
        current="envanter"
        iterations={inventory.ok ? inventory.data.iterations : []}
        sprints={inventory.ok ? inventory.data.sprints : []}
        sprintId={inventory.ok ? (inventory.data.selectedSprint?.id ?? null) : null}
        iterationId={inventory.ok ? inventory.data.iterationId : null}
      />
    );
    if (!inventory.ok) {
      return (
        <>
          {modeSwitch}
          <Card>
            <CardContent>
              <StatusMessage variant="error">{inventory.message}</StatusMessage>
            </CardContent>
          </Card>
        </>
      );
    }
    return <InventoryResultsView data={inventory.data} modeSwitch={modeSwitch} />;
  }

  // Sprint görünümü: dönem seçiliyse ve ?sprint= o dönemde değilse dönemin en son yayımlanan sprinti gösterilir.
  const [scope, role] = await Promise.all([getResultScope(), getCurrentRole()]);
  const knownIteration = scope.iterations.some((item) => item.id === iterationParam) ? iterationParam : null;
  const resolvedSprint = resolveSprint(scope.sprints, { sprintId: sprintParam, iterationId: knownIteration, mode: "sprint" });
  const result = await getTeamResultsPageData(resolvedSprint?.id ?? parseSprintParam(params[SPRINT_PARAM]));

  if (!result.ok) {
    return (
      <>
        <ResultsModeSwitch current="sprint" iterations={scope.iterations} iterationId={knownIteration} />
        <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
      </>
    );
  }

  // Rol yalnız düzeni seçer (prototip PAGES.dir); erişim kontrolü data.ts'deki izin kontrolündedir.
  const audience = role.status === "ok" && role.role === "direktor" ? "director" : "program";
  const canReadProgramLevels =
    role.status === "ok" && (role.role === "direktor" || role.role === "program_ekibi");

  // Efe (21 Ara): program seviyesi elle seçilmez; seçili sprintin genel puanı (sprintScore) programın seviye
  // listesine (iteration_levels, RLS) göre sınıflanır. Aynı kart iki görünümde; düzenleme yalnız program ekibinde.
  const iterationId = result.data.iterationId ?? null;
  const iterationLevels =
    canReadProgramLevels && result.data.selectedSprint !== null && iterationId !== null
      ? await listIterationLevelsForCard(iterationId, "program")
      : null;
  const sprintAverage =
    result.data.sprintComparison?.rows.find((row) => row.sprintId === result.data.selectedSprint?.id)?.average ??
    result.data.programOverview?.overall.average ??
    null;
  // Seviye sayfaları seçili sprintin iterasyonunu açar ve "Sonuçlara dön" için sprint/sekmeyi taşır.
  const tab = parseTeamResultsTab(params[TAB_PARAM]);
  const programLevelsHref = levelPageHref("program", iterationId, {
    sprintId: result.data.selectedSprint?.id ?? null,
    tab,
  });
  const programLevelCard =
    iterationLevels !== null && result.data.selectedSprint !== null ? (
      <IterationLevelCard
        sprintName={result.data.selectedSprint.name}
        average={sprintAverage}
        levels={iterationLevels}
        canEdit={role.status === "ok" && role.role === "program_ekibi"}
        editHref={programLevelsHref}
      />
    ) : undefined;

  // Sprintin kişileri: yalnız program ekibi rolüne üretilir; getSprintPeople sunucuda rolü ayrıca kontrol eder.
  const selectedSprint = result.data.selectedSprint;
  const isProgramTeam = role.status === "ok" && role.role === "program_ekibi";
  // Efe (22 Ara): kişiler ayrı sekmede; veri yalnız o sekme açıkken okunur.
  const peopleResult =
    isProgramTeam && tab === "people" && selectedSprint !== null
      ? await getSprintPeople(result.data.teams.map((team) => ({ periodId: team.periodId, teamName: team.teamName })))
      : null;
  const peopleCard =
    peopleResult && selectedSprint ? (
      <SprintPeopleCard
        people={peopleResult.ok ? peopleResult.data : []}
        errorMessage={peopleResult.ok ? undefined : peopleResult.message}
        sprintId={selectedSprint.id}
        sprintName={selectedSprint.name}
      />
    ) : undefined;

  return (
    <>
    <ResultsModeSwitch
      current="sprint"
      iterations={scope.iterations}
      sprints={scope.sprints.length > 0 ? scope.sprints : result.data.sprints.map((sprint) => ({ ...sprint, iterationId }))}
      iterationId={iterationId}
      sprintId={selectedSprint?.id ?? null}
      sprintHref={(id, sprintIteration) =>
        `${teamResultsHref(id, tab)}${sprintIteration ? `&${INVENTORY_ITERATION_PARAM}=${sprintIteration}` : ""}`
      }
      iterationHref={(id) =>
        resultsModeHref("sprint", { iterationId: id, extra: tab === "people" ? [[TAB_PARAM, PEOPLE_TAB]] : [] })
      }
    />
    <TeamResultsView
      data={result.data}
      hideSprintSwitch
      audience={audience}
      people={peopleCard}
      tab={tab}
      programLevel={programLevelCard}
      programLevelLink={
        <Suspense fallback={null}>
          <ProgramLevelNavLink href={programLevelsHref} />
        </Suspense>
      }
    />
    </>
  );
}
