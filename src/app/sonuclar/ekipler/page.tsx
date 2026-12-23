import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { PeriodSelect } from "@/components/ui-kit/period-select";
import { PageHeader } from "@/components/ui-kit/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { ActionMenu } from "@/components/ui-kit/action-menu";
import { getInventoryResults, getResultScope } from "@/features/inventory-results/data";
import { InventoryPersonDetail } from "@/features/inventory-results/inventory-person-detail";
import { InventoryResultsView } from "@/features/inventory-results/inventory-results-view";
import {
  INVENTORY_ITERATION_PARAM,
  inventoryScopeHref,
  parseInventoryIteration,
  parsePositiveId,
  parseResultsMode,
  resolveSprint,
  resolveTeam,
  RESULTS_MODE_PARAM,
  RESULTS_SPRINT_PARAM,
  RESULTS_TEAM_PARAM,
  resultsModeHref,
  resultsModeLabel,
} from "@/features/inventory-results/results-mode";
import {
  InventoryResultsLink,
  ResultsScopeSelectors,
  SprintResultsLink,
} from "@/features/inventory-results/results-mode-switch";
import { IterationLevelCard } from "@/features/program-levels/iteration-level-card";
import { listIterationLevelsForCard } from "@/features/program-levels/iteration-levels-data";
import { LEVEL_PAGES, levelPageHref } from "@/features/program-levels/level-pages";
import { canOpenProgramLevels } from "@/features/program-levels/program-level-nav-link";
import { getSprintPeople } from "@/features/sprint-people/data";
import type { SprintPeriodRef } from "@/features/sprint-people/build-sprint-people";
import { LevelDistribution } from "@/features/sprint-people/level-distribution";
import { SprintPeopleCard } from "@/features/sprint-people/sprint-people-card";
import { getTeamResultsPageData } from "@/features/team-results/data";
import { IMPORTS_HREF } from "@/features/team-results/imports-link";
import { ResultsSummarySection, resultsSubtitle } from "@/features/team-results/results-overview-view";
import { buildTeamSummaryModel } from "@/features/team-results/team-summary";
import { parseTeamResultsTab, PEOPLE_TAB, TAB_PARAM, TeamResultsView } from "@/features/team-results/team-results-view";
import { getCurrentRole } from "@/lib/auth/guard";

// Efe (23 Ara): sekme başlığı görünümün adıdır: "Sprint sonuçları" ya da "Envanter sonuçları" (?gorunum=envanter).
// Sayfanın geri kalanı da istek anında okunduğu için searchParams okumak ön-render'ı bozmaz.
export async function generateMetadata({ searchParams }: PageProps<"/sonuclar/ekipler">): Promise<Metadata> {
  const params = await searchParams;
  return { title: resultsModeLabel(parseResultsMode(params[RESULTS_MODE_PARAM])) };
}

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

/** Araç çubuğundaki "İşlemler" menüsü: her bağlantı yalnız açabilecek role; hiçbiri yoksa menü çizilmez. */
async function ResultsActionMenu({ programLevelsHref, canImport }: { programLevelsHref: string; canImport: boolean }) {
  const items = [
    ...((await canOpenProgramLevels()) ? [{ label: LEVEL_PAGES.program.title, href: programLevelsHref }] : []),
    // Efe (22 Ara): aktarım sayfaları yalnız program ekibi rolüne açık (requireRole).
    ...(canImport ? [{ label: "Aktarım", href: IMPORTS_HREF }] : []),
  ];
  return <ActionMenu items={items} />;
}

/** Kişilerin seviye dağılımı (yalnız program ekibi). Okunamazsa kart onsuz gösterilir. */
async function PeopleLevelDistribution({ periods, iterationId }: { periods: SprintPeriodRef[]; iterationId: number }) {
  const [people, levels] = await Promise.all([getSprintPeople(periods), listIterationLevelsForCard(iterationId, "person")]);
  return people.ok && levels !== null ? <LevelDistribution people={people.data} levels={levels} /> : null;
}

async function TeamResultsContent({ searchParams }: { searchParams: PageProps<"/sonuclar/ekipler">["searchParams"] }) {
  // İstek anında okunan veri: getCurrentRole rol süresi için saati (new Date()) okur; cacheComponents
  // ön-render sırasında bunu hata sayar, bu yüzden önce gerçek isteği bekle.
  await connection();
  const params = await searchParams;

  // Efe (22 Ara): iki görünüm, "Sprint sonuçları" ve "Envanter sonuçları" (?gorunum=envanter); Dönem → Sprint → Ekip
  // seçicileri (?iterasyon=, ?sprint= ve ?ekip=) iki görünümde ortak. Efe (23 Ara): üstteki "Sonuç türü" barı kalktı;
  // envanter görünümü adresle açılır (menüde öğesi yok), seçiciler başlık satırında. Sprint ortak.sprints satırı, ekip ortak.squads
  // satırıdır. Envanter görünümü sprint sonuç verisini okumaz; rol ve kişi listesi kuralı getInventoryResults içinde
  // (kişi listesi yalnız program ekibine).
  const sprintParam = parsePositiveId(params[RESULTS_SPRINT_PARAM]);
  const iterationParam = parseInventoryIteration(params[INVENTORY_ITERATION_PARAM]);
  const teamParam = parsePositiveId(params[RESULTS_TEAM_PARAM]);
  if (parseResultsMode(params[RESULTS_MODE_PARAM]) === "envanter") {
    // Kişi ayrıntısı (eski Başlangıç envanteri sonuçları sayfası): ?katilimci= ile; yalnız program ekibi (responses:read).
    if (params.katilimci !== undefined) {
      const scope = await getResultScope();
      const knownIteration = scope.iterations.some((item) => item.id === iterationParam) ? iterationParam : null;
      const sprint = resolveSprint(scope.sprints, { sprintId: sprintParam, iterationId: knownIteration });
      const iterationId = sprint?.iterationId ?? iterationParam;
      const teamId = resolveTeam(sprint?.teamIds ?? [], teamParam);
      return (
        <InventoryPersonDetail
          params={params}
          backHref={inventoryScopeHref({ iterationId, sprintId: sprint?.id ?? null, teamId })}
          selectors={
            <ResultsScopeSelectors
              current="envanter"
              iterations={scope.iterations}
              sprints={scope.sprints}
              teams={scope.teams}
              iterationId={iterationId}
              sprintId={sprint?.id ?? null}
              teamId={teamId}
            />
          }
        />
      );
    }
    const inventory = await getInventoryResults({ sprintId: sprintParam, iterationId: iterationParam, teamId: teamParam });
    if (!inventory.ok) {
      return (
        <>
          <PageHeader
            title={resultsModeLabel("envanter")}
            actions={<SprintResultsLink iterationId={iterationParam} />}
          />
          <Card>
            <CardContent>
              <StatusMessage variant="error">{inventory.message}</StatusMessage>
            </CardContent>
          </Card>
        </>
      );
    }
    const selectors = (
      <ResultsScopeSelectors
        current="envanter"
        iterations={inventory.data.iterations}
        sprints={inventory.data.sprints}
        teams={inventory.data.teams}
        iterationId={inventory.data.iterationId}
        sprintId={inventory.data.selectedSprint?.id ?? null}
        teamId={inventory.data.selectedTeamId}
      />
    );
    return <InventoryResultsView data={inventory.data} selectors={selectors} />;
  }

  // Sprint görünümü: kapsamı (dönemde olmayan sprint → dönemin en son sprinti, sprintte olmayan ekip → Tüm ekipler)
  // getTeamResultsPageData çözer; seçiciler onun seçimini gösterir. Dönem listesi ve sprintlerin ekipleri getResultScope'tan.
  const [scope, role] = await Promise.all([getResultScope(), getCurrentRole()]);
  const knownIteration = scope.iterations.some((item) => item.id === iterationParam) ? iterationParam : null;
  // 085: ?sprint= yoksa "Tüm sprintler"; ekip seçimi yalnız bir sprint seçiliyken geçerlidir (Ekip seçici de o zaman görünür).
  const result = await getTeamResultsPageData({
    iterationId: knownIteration,
    sprintId: sprintParam,
    teamId: sprintParam !== null ? teamParam : null,
  });
  const tab = parseTeamResultsTab(params[TAB_PARAM]);
  const tabExtra: [string, string][] = tab === "people" ? [[TAB_PARAM, PEOPLE_TAB]] : [];

  if (!result.ok) {
    return (
      <>
        <PageHeader
          title={resultsModeLabel("sprint")}
          actions={
            <ResultsScopeSelectors
              current="sprint"
              iterations={scope.iterations}
              iterationId={knownIteration}
              extra={tabExtra}
            />
          }
        />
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
  // "Envanter sonuçları →" yalnız program ekibine: direktörlük ekranında sonuçlardan başka bölüm ya da bağlantı yok.
  // Bağlantı yalnız gezinmedir; yetki envanter sayfasında (requireRole) denetlenir.
  const canOpenInventory = role.status === "ok" && role.role === "program_ekibi";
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
  const programLevelsHref = levelPageHref("program", iterationId, {
    sprintId: result.data.selectedSprint?.id ?? null,
    tab,
    teamId: result.data.selectedTeamId ?? null,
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
  const sprintPeriods = result.data.teams.map((team) => ({ periodId: team.periodId, teamName: team.teamName }));
  const peopleResult =
    isProgramTeam && tab === "people" && selectedSprint !== null
      ? await getSprintPeople(sprintPeriods)
      : null;
  const peopleCard =
    peopleResult && selectedSprint ? (
      <SprintPeopleCard
        people={peopleResult.ok ? peopleResult.data : []}
        errorMessage={peopleResult.ok ? undefined : peopleResult.message}
        sprintId={selectedSprint.id}
        sprintName={selectedSprint.name}
        teamId={result.data.selectedTeamId ?? null}
      />
    ) : undefined;

  // 086: başlık satırı (alt yazı, Dönem seçici, PDF), özet satırı ve sprint sütunlu büyük kart. Sprint ve Ekip
  // seçicileri bu görünümde çizilmez; adres ?sprint= ile bir sprint taşıyorsa (eski bağlantılar) başlık satırı onları
  // Dönem seçicinin yanında yine gösterir ve alt bölümler o sprinti gösterir. ?sprint= yoksa alt bölümler dönemin en
  // son sprintidir.
  const explicitSprint = selectedSprint !== null && sprintParam === selectedSprint.id;
  const overview = result.data.overview ?? null;
  // 23 Ara (Tech Lead, PO): kart birimi sprint + ekip; sütun ve kart bağlantıları ekip detayına gider (teamDetailHref).
  // Yayımlanmış sonuç yoksa örnek veri gösterilmez: TeamResultsView boş durumu (EmptyState) çizer.
  const summary = overview ? buildTeamSummaryModel(overview) : null;
  const summarySection = summary ? <ResultsSummarySection model={summary} /> : undefined;
  const periodSelect =
    scope.iterations.length > 0 ? (
      <PeriodSelect
        label="Dönem"
        options={scope.iterations.map((iteration) => ({
          id: String(iteration.id),
          label: iteration.name,
          href: resultsModeHref("sprint", { iterationId: iteration.id, extra: tabExtra }),
        }))}
        selectedId={iterationId !== null ? String(iterationId) : null}
      />
    ) : undefined;
  const sprintTeamSelectors = explicitSprint ? (
    <ResultsScopeSelectors
      current="sprint"
      sprints={scope.sprints}
      teams={scope.teams}
      iterationId={iterationId}
      sprintId={selectedSprint.id}
      teamId={result.data.selectedTeamId}
      extra={tabExtra}
      allSprintsLabel="Tüm sprintler"
    />
  ) : null;
  const titleSelectors =
    periodSelect || sprintTeamSelectors ? (
      <>
        {periodSelect}
        {sprintTeamSelectors}
      </>
    ) : undefined;

  return (
    <TeamResultsView
      subtitle={resultsSubtitle(summary)}
      periodSelect={titleSelectors}
      overview={summarySection}
      data={result.data}
      audience={audience}
      people={peopleCard}
      tab={tab}
      programLevel={programLevelCard}
      levelDistribution={
        isProgramTeam && tab === "overview" && iterationId !== null ? (
          <Suspense fallback={null}>
            <PeopleLevelDistribution periods={sprintPeriods} iterationId={iterationId} />
          </Suspense>
        ) : undefined
      }
      // #236: "İşlemler" menüsü (program seviyesi, aktarım); her bağlantı yalnız açabilecek role. Efe (23 Ara):
      // "Sonuç türü" sekmeleri kalktığı için başlık satırında, seçicilerin yanında.
      // 23 Ara: "Envanter sonuçları →" envanter görünümündeki "Sprint sonuçları →" bağlantısının simetriği.
      actions={
        canOpenInventory || audience === "program" ? (
          <>
            {canOpenInventory && <InventoryResultsLink iterationId={iterationId} />}
            {audience === "program" && (
              <Suspense fallback={null}>
                <ResultsActionMenu programLevelsHref={programLevelsHref} canImport={isProgramTeam} />
              </Suspense>
            )}
          </>
        ) : undefined
      }
      // ?sprint= yoksa alt bölümler dönemin en son sprintini gösterir; bunu başlarında yazar.
      latestSprintName={explicitSprint || selectedSprint === null ? undefined : selectedSprint.name}
    />
  );
}
