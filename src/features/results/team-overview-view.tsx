"use client";

import { ChevronRight, CircleCheck, Clock, ListChecks, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { selectClassName } from "@/features/period/form-styles";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ProgressRing } from "@/components/ui-kit/progress-ring";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import {
  countTeamParticipants,
  sortTeamCompletionRates,
  teamFilterKey,
  type CompletionRate,
  type OverallCompletionData,
} from "./completion";
import { EMPTY_ITERATION_DESCRIPTION, EMPTY_ITERATION_MESSAGE } from "./iteration-completion";
import { teamRateBadgeVariant, teamRateLabel } from "./overall-completion-view";
import type { TimelineStep } from "./period-milestones";
import { PeriodTimelineCard } from "./period-timeline-card";
import { teamDetailPath } from "./team-detail";

const DESCRIPTION = "Seçili dönemde her ekibin değerlendirme görevlerini ne kadar tamamladığı.";

/** Program team overview (Efe rev33): one card per team with its overall completion. */
export function TeamOverviewView({
  data,
  timeline = [],
  questionSetLabel = null,
}: {
  data: OverallCompletionData;
  /** Efe (21 Ara): "13 soru" / "13–15 soru" of the evaluations; null → not shown. */
  questionSetLabel?: string | null;
  /** Efe rev42: the selected period's stages, built on the server; empty → no calendar card. */
  timeline?: readonly TimelineStep[];
}) {
  const { periods, selectedPeriod, completion, teamCompletions, participantsByTeam } = data;
  const description = data.selectedSprint
    ? "Seçili sprintte her ekibin değerlendirme görevlerini ne kadar tamamladığı."
    : data.scope
    ? "Seçili program dönemindeki bütün değerlendirmelerde her ekibin görevlerini ne kadar tamamladığı."
    : DESCRIPTION;

  const { sprints, selectedSprint = null } = data;
  const selects = selectedPeriod ? (
    <>
      <OverviewPeriodSelect periods={periods} selectedId={selectedPeriod.id} />
      {sprints && sprints.length > 0 ? (
        <OverviewSprintSelect
          sprints={sprints}
          selectedId={selectedSprint?.id ?? null}
          periodId={selectedPeriod.id}
        />
      ) : null}
    </>
  ) : null;

  // 049 (EK 1): a program period without evaluations is listed; it shows an empty state.
  if (selectedPeriod && !completion && data.scope) {
    return (
      <section className="space-y-6" aria-labelledby="team-overview-heading">
        <PageHeader
          title="Genel bakış"
          titleId="team-overview-heading"
          description={description}
          actions={selects}
        />
        <EmptyState
          icon={<ListChecks />}
          titleAs="h2"
          title={EMPTY_ITERATION_MESSAGE}
          description={EMPTY_ITERATION_DESCRIPTION}
        />
      </section>
    );
  }

  if (!selectedPeriod || !completion) {
    return (
      <section className="space-y-6" aria-labelledby="team-overview-heading">
        <PageHeader title="Genel bakış" titleId="team-overview-heading" description={DESCRIPTION} />
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">
              Görüntülenecek açık veya geçmiş değerlendirme dönemi bulunmuyor.
            </p>
          </CardContent>
        </Card>
      </section>
    );
  }

  const participantCounts = new Map(
    participantsByTeam.map((group) => [teamFilterKey(group.teamId), countTeamParticipants(group)]),
  );
  const teams = sortTeamCompletionRates(teamCompletions, "desc");

  return (
    <section className="space-y-6" aria-labelledby="team-overview-heading">
      <PageHeader
        title="Genel bakış"
        titleId="team-overview-heading"
        description={description}
        actions={selects}
      />

      <ProgramSummaryCard
        completion={completion}
        period={selectedPeriod}
        sprint={selectedSprint}
        questionSetLabel={questionSetLabel}
        // The "Ekipsiz" card (mentor tasks) is not a team.
        teamCount={teams.filter((team) => team.teamId !== null).length}
        completedTeamCount={teams.filter((team) => team.teamId !== null && (team.completion.percent ?? 0) >= 100).length}
      />

      {teams.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2" aria-label="Ekiplerin tamamlama oranı">
          {teams.map((team) => {
            const { percent, completed, assigned, remaining } = team.completion;
            const participants = participantCounts.get(teamFilterKey(team.teamId)) ?? 0;
            return (
              <li key={teamFilterKey(team.teamId)}>
                {/* Efe rev35, 21 Ara: the whole card opens the team detail (/ilerleme/ekip), keeping the period. */}
                <Link
                  href={teamDetailPath(teamFilterKey(team.teamId), selectedPeriod.id, undefined, selectedSprint?.id)}
                  aria-label={`${team.teamName} ekip detayı, %${percent ?? "—"} tamamlandı`}
                  className="group block h-full rounded-[var(--radius-card)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                >
                  <Card className="h-full transition-[border-color,box-shadow] group-hover:border-[var(--accent-default)] group-hover:shadow-[var(--shadow-pop)]">
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle as="h2" className="truncate">
                          {team.teamName}
                        </CardTitle>
                        <CardDescription>{participants} katılımcı</CardDescription>
                      </div>
                      {percent !== null && (
                        <Badge variant={teamRateBadgeVariant(percent)}>
                          {teamRateLabel(percent)}
                        </Badge>
                      )}
                    </CardHeader>
                    <CardContent className="flex items-center gap-5 lg:gap-8">
                      <ProgressRing
                        percent={percent ?? 0}
                        size={104}
                        strokeWidth={10}
                        label={`${team.teamName} tamamlama oranı`}
                      >
                        <span className="font-heading text-xl font-semibold tabular-nums">
                          {percent === null ? "—" : `%${percent}`}
                        </span>
                      </ProgressRing>
                      <dl className="grid gap-1.5 text-sm tabular-nums lg:text-base">
                        <div className="flex gap-2">
                          <dt className="text-muted-foreground">Tamamlanan</dt>
                          <dd className="font-medium">{completed}/{assigned}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-muted-foreground">Kalan</dt>
                          <dd className="font-medium">{remaining}</dd>
                        </div>
                      </dl>
                      <ChevronRight
                        aria-hidden="true"
                        className="ml-auto size-5 shrink-0 text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]"
                      />
                    </CardContent>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {/* Efe rev42: the period calendar at the very bottom. */}
      <PeriodTimelineCard periodTitle={selectedPeriod.title} steps={timeline} />
    </section>
  );
}

/** "Dönem" select; 049 (EK 1): program periods, e.g. "Güz 2026 Dönemi (Açık)". */
function OverviewPeriodSelect({
  periods,
  selectedId,
}: {
  periods: OverallCompletionData["periods"];
  selectedId: string;
}) {
  const router = useRouter();
  return (
    <div className="space-y-1.5">
      <label htmlFor="overview-period-select" className="block text-sm font-medium">
        Dönem
      </label>
      <select
        id="overview-period-select"
        value={selectedId}
        onChange={(event) => router.push(`/genel-bakis?donem=${encodeURIComponent(event.target.value)}`)}
        className={cn(selectClassName, "min-w-56")}
      >
        {periods.map((period) => (
          <option key={period.id} value={period.id}>
            {period.title} ({period.statusLabel})
          </option>
        ))}
      </select>
    </div>
  );
}

/** "Sprint" select beside "Dönem": the sprints of the selected program period. */
function OverviewSprintSelect({
  sprints,
  selectedId,
  periodId,
}: {
  sprints: NonNullable<OverallCompletionData["sprints"]>;
  selectedId: string | null;
  periodId: string;
}) {
  const router = useRouter();
  return (
    <div className="space-y-1.5">
      <label htmlFor="overview-sprint-select" className="block text-sm font-medium">
        Sprint
      </label>
      <select
        id="overview-sprint-select"
        value={selectedId ?? undefined}
        onChange={(event) => {
          const params = new URLSearchParams({ donem: periodId, sprint: event.target.value });
          router.push(`/genel-bakis?${params}`);
        }}
        className={cn(selectClassName, "min-w-56")}
      >
        {sprints.map((sprint) => (
          <option key={sprint.id} value={sprint.id}>
            {sprint.title} ({sprint.statusLabel})
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Efe rev36: program-wide completion as a full-width card over the team cards,
 * built like the top card of /ilerleme (ProgressRing + inset KpiCards).
 */
function ProgramSummaryCard({
  completion,
  period,
  sprint,
  questionSetLabel,
  teamCount,
  completedTeamCount,
}: {
  completion: CompletionRate;
  period: NonNullable<OverallCompletionData["selectedPeriod"]>;
  sprint: OverallCompletionData["selectedSprint"];
  questionSetLabel: string | null;
  teamCount: number;
  completedTeamCount: number;
}) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-8">
        <ProgressRing percent={completion.percent ?? 0} size={144} label="Program geneli tamamlama oranı">
          <div>
            <p className="font-heading text-3xl font-semibold tabular-nums">
              {completion.percent === null ? "—" : `%${completion.percent}`}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {completion.completed}/{completion.assigned} görev
            </p>
          </div>
        </ProgressRing>

        <div className="min-w-[260px] flex-1 space-y-5">
          <div>
            <CardTitle as="h2" className="text-xl">
              Program geneli
            </CardTitle>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <CardDescription>
                {period.title}
                {sprint ? ` · ${sprint.title}` : ""}
                {questionSetLabel ? ` · ${questionSetLabel}` : ""}
              </CardDescription>
              <Badge variant={(sprint ?? period).status === "active" ? "info" : "neutral"}>
                {(sprint ?? period).statusLabel}
              </Badge>
            </div>
            {completion.percent === null && (
              <p className="mt-2 text-sm font-medium text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard variant="inset" label="Atanan görev" value={completion.assigned} icon={<ListChecks />} tone="accent" />
            <KpiCard
              variant="inset"
              label="Tamamlanan görev"
              value={completion.completed}
              icon={<CircleCheck />}
              tone="success"
            />
            <KpiCard variant="inset" label="Kalan görev" value={completion.remaining} icon={<Clock />} tone="info" />
            <KpiCard
              variant="inset"
              label="Tamamlayan ekip"
              value={`${completedTeamCount}/${teamCount}`}
              icon={<Users />}
              tone="neutral"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
