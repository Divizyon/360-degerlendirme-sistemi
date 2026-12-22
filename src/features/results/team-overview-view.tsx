"use client";

import { Bell, ChevronRight, ListChecks } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { selectClassName } from "@/features/period/form-styles";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import {
  countTeamParticipants,
  hasUnsubmittedParticipantTasks,
  teamFilterKey,
  type CompletionActivity,
  type CompletionRate,
  type OverallCompletionData,
  type TeamCompletionSummary,
} from "./completion";
import { bulkReminderPeriodIds, EMPTY_ITERATION_DESCRIPTION, EMPTY_ITERATION_MESSAGE } from "./iteration-completion";
import { teamRateBadgeVariant, teamRateLabel } from "./overall-completion-view";
import type { TimelineStep } from "./period-milestones";
import { PeriodTimelineCard } from "./period-timeline-card";
import { SendBulkReminderButton } from "./send-bulk-reminder-button";
import { teamDetailPath } from "./team-detail";
import { CompletedSparkline, CompletedTrendChart, TeamTasksChart } from "./team-overview-charts";
import {
  closingDays,
  cumulativeCompleted,
  finishedTeamCount,
  laggingTeam,
  percentText,
  teamBars,
  teamsFromBehind,
  type CumulativePoint,
} from "./team-overview-data";

const DESCRIPTION = "Seçili dönemde her ekibin değerlendirme görevlerini ne kadar tamamladığı.";
const END_FORMAT = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});

/**
 * Program team overview. Efe (22 Ara, UI/UX revizesi): KPI cards with small charts, the
 * completed-tasks trend and the teams' tasks chart, then the teams table (from the furthest
 * behind; each name opens the team detail, rev35) beside the period calendar. Everything comes
 * from OverallCompletionData; the period and sprint selects, the question count, "Tamamlayan
 * ekip" and the empty states stay.
 */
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
  const pendingTeams = new Set(
    participantsByTeam
      .filter((group) => group.participants.some(hasUnsubmittedParticipantTasks))
      .map((group) => teamFilterKey(group.teamId)),
  );
  // Reminders go to the open evaluations of the shown sprint, only to people with a pending task.
  const reminderPeriodIds = bulkReminderPeriodIds(data);
  const canRemind = reminderPeriodIds.length > 0;
  const teams = teamsFromBehind(teamCompletions);
  const shown = selectedSprint ?? selectedPeriod;
  const points = cumulativeCompleted(data.activity, completion.completed);
  const finished = finishedTeamCount(teamCompletions);
  const lagging = laggingTeam(teamCompletions);
  const teamLink = (team: TeamCompletionSummary) =>
    teamDetailPath(teamFilterKey(team.teamId), selectedPeriod.id, undefined, selectedSprint?.id);
  const remindButton = (team: TeamCompletionSummary, label: string, variant: "outline" | "default") =>
    canRemind && pendingTeams.has(teamFilterKey(team.teamId)) ? (
      <SendBulkReminderButton
        periodId={reminderPeriodIds}
        label={label}
        ariaLabel={`${label}: ${team.teamName} ekibinde bekleyen görevi olanlara`}
        team={{ key: teamFilterKey(team.teamId), name: team.teamName }}
        trigger={{ icon: <Bell aria-hidden="true" />, variant, size: "sm" }}
      />
    ) : null;

  return (
    <section className="space-y-6" aria-labelledby="team-overview-heading">
      <PageHeader
        title="Genel bakış"
        titleId="team-overview-heading"
        description={description}
        actions={selects}
      />

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-[var(--text-secondary)]">
          {selectedPeriod.title}
          {selectedSprint ? ` · ${selectedSprint.title}` : ""}
          {questionSetLabel ? ` · ${questionSetLabel}` : ""}
        </p>
        <Badge variant={shown.status === "active" ? "info" : "neutral"}>{shown.statusLabel}</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CompletedCard completion={completion} points={points} />
        <RemainingCard completion={completion} />
        <ClosingCard range={shown} activity={data.activity} />
        <LaggingCard team={lagging} anyTeam={finished.total > 0} remind={lagging ? remindButton(lagging, "Ekibe hatırlat", "outline") : null} />
      </div>

      {completion.percent === null && (
        <p className="text-sm font-medium text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
      )}

      {completion.assigned > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle as="h2">Tamamlanan görevler</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-3xl font-semibold tabular-nums">{completion.completed}</span>
                {points.length > 0 && <Badge variant="success">bugün +{points.at(-1)?.added ?? 0}</Badge>}
              </div>
              <CardDescription>Toplam, son 7 günün sonunda</CardDescription>
            </CardHeader>
            <CardContent>
              {points.length > 0 ? (
                <CompletedTrendChart points={points} />
              ) : (
                <p className="text-sm text-muted-foreground">Günlük tamamlama verisi yok.</p>
              )}
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle as="h2">Ekiplerin görevleri</CardTitle>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-heading text-3xl font-semibold tabular-nums">{percentText(completion)}</span>
                <span className="text-sm text-[var(--text-secondary)] tabular-nums">
                  program geneli · {completion.completed}/{completion.assigned} görev
                </span>
              </div>
              <CardDescription className="tabular-nums">
                Tamamlayan ekip {finished.finished}/{finished.total}
              </CardDescription>
              <ChartLegend />
            </CardHeader>
            <CardContent>
              <TeamTasksChart bars={teamBars(teams)} />
            </CardContent>
          </Card>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-h3">Ayrıntılar</h2>
        <div className={cn("grid gap-4", timeline.length > 0 && "lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]")}>
          <Card className="min-w-0">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle as="h2">Ekipler</CardTitle>
              {canRemind && pendingTeams.size > 0 && (
                <SendBulkReminderButton
                  periodId={reminderPeriodIds}
                  trigger={{ icon: <Bell aria-hidden="true" />, variant: "outline", size: "sm" }}
                />
              )}
            </CardHeader>
            <CardContent>
              {teams.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table aria-label="Ekiplerin tamamlama oranı">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Ekip</TableHead>
                          <TableHead>İlerleme</TableHead>
                          <TableHead className="text-right">Tamamlanan</TableHead>
                          <TableHead className="text-right">Oran</TableHead>
                          {canRemind && <TableHead className="text-right">Hatırlatma</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teams.map((team) => (
                          // Efe (23 Ara): the whole row opens the team detail (stretched link from the team name).
                          <TableRow key={teamFilterKey(team.teamId)} className="relative cursor-pointer">
                            <TableCell>
                              <TeamNameLink
                                team={team}
                                href={teamLink(team)}
                                participants={participantCounts.get(teamFilterKey(team.teamId)) ?? 0}
                              />
                            </TableCell>
                            <TableCell className="min-w-28">
                              <MeterBar percent={team.completion.percent ?? 0} />
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {team.completion.completed}/{team.completion.assigned}
                            </TableCell>
                            <TableCell className="text-right">
                              <RateBadge percent={team.completion.percent} />
                            </TableCell>
                            {canRemind && (
                              <TableCell className="text-right">
                                {/* Above the stretched link: the button does its own job, the row link is not hit. */}
                                <div data-slot="row-action" className="relative z-10 inline-block">
                                  {remindButton(team, "Hatırlat", "outline")}
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {/* Phones: one block per team instead of the table (no sideways scroll). */}
                  <ul className="divide-y divide-[var(--border-default)] md:hidden" aria-label="Ekiplerin tamamlama oranı">
                    {teams.map((team) => (
                      <li
                        key={teamFilterKey(team.teamId)}
                        className="relative cursor-pointer space-y-2 py-4 transition-colors first:pt-0 last:pb-0 hover:bg-[var(--bg-row-hover)]"
                      >
                        <TeamNameLink
                          team={team}
                          href={teamLink(team)}
                          participants={participantCounts.get(teamFilterKey(team.teamId)) ?? 0}
                        />
                        <MeterBar percent={team.completion.percent ?? 0} />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
                          <span>
                            Tamamlanan {team.completion.completed}/{team.completion.assigned}
                          </span>
                          <RateBadge percent={team.completion.percent} />
                        </div>
                        <div data-slot="row-action" className="relative z-10 w-fit">
                          {remindButton(team, "Hatırlat", "outline")}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </CardContent>
          </Card>
          {/* Efe rev42: the period calendar stays last (beside the table on wide screens). */}
          <PeriodTimelineCard periodTitle={selectedPeriod.title} steps={timeline} orientation="vertical" />
        </div>
      </div>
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

function CompletedCard({ completion, points }: { completion: CompletionRate; points: readonly CumulativePoint[] }) {
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle as="h2" className="text-base">
            Tamamlanan görev
          </CardTitle>
          {completion.percent !== null && <Badge variant="success">{percentText(completion)}</Badge>}
        </div>
        <p className="font-heading text-3xl font-semibold tabular-nums">{completion.completed}</p>
        <CardDescription className="tabular-nums">Toplam {completion.assigned} görev</CardDescription>
      </CardHeader>
      <CardContent>
        <CompletedSparkline points={points} />
      </CardContent>
    </Card>
  );
}

function RemainingCard({ completion }: { completion: CompletionRate }) {
  const share = completion.assigned > 0 ? Math.round((completion.remaining / completion.assigned) * 100) : 0;
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          Kalan görev
        </CardTitle>
        <p className="font-heading text-3xl font-semibold tabular-nums">{completion.remaining}</p>
        <CardDescription className="tabular-nums">
          {completion.assigned > 0 ? `Görevlerin %${share} kadarı` : "Atanan görev yok"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <MeterBar percent={share} color="var(--text-secondary)" />
      </CardContent>
    </Card>
  );
}

function ClosingCard({
  range,
  activity,
}: {
  range: { startsAt: string; endsAt?: string };
  activity: CompletionActivity | undefined;
}) {
  const days = range.endsAt ? closingDays({ startsAt: range.startsAt, endsAt: range.endsAt }, activity) : null;
  const daysLeft = activity?.daysLeft ?? null;
  const end = range.endsAt && !Number.isNaN(Date.parse(range.endsAt)) ? END_FORMAT.format(new Date(range.endsAt)) : null;
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          Kapanışa kalan
        </CardTitle>
        <p className="font-heading text-3xl font-semibold tabular-nums">
          {daysLeft === null ? "Açık değil" : `${daysLeft} gün`}
        </p>
        {end && <CardDescription className="tabular-nums">{end}</CardDescription>}
      </CardHeader>
      {days && (
        <CardContent className="space-y-2">
          <div className="flex gap-0.5" aria-hidden="true">
            {Array.from({ length: days.totalDays }, (_, index) => (
              <span
                key={index}
                className={cn(
                  "h-2.5 min-w-0 flex-1 rounded-sm",
                  index < days.passedDays ? "bg-[var(--accent-default)]" : "bg-[var(--bg-muted)]",
                )}
              />
            ))}
          </div>
          <p className="text-sm text-[var(--text-secondary)] tabular-nums">
            {`Geçen gün ${days.passedDays}/${days.totalDays}`}
          </p>
        </CardContent>
      )}
    </Card>
  );
}

function LaggingCard({
  team,
  anyTeam,
  remind,
}: {
  team: TeamCompletionSummary | null;
  anyTeam: boolean;
  remind: React.ReactNode;
}) {
  return (
    // Efe (23 Ara): neutral like the other cards; the amber shows only while the reminder button is
    // hovered or focused (the card follows the button through :has, not the whole card's hover).
    <Card
      className={cn(
        "min-w-0 gap-3 transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none",
        "has-[button:hover,button:focus-visible]:border-[var(--accent-default)] has-[button:hover,button:focus-visible]:shadow-[var(--shadow-pop)]",
        "has-[button:hover,button:focus-visible]:ring-2 has-[button:hover,button:focus-visible]:ring-[var(--accent-subtle)]",
      )}
    >
      <CardHeader>
        <Bell
          aria-hidden="true"
          data-slot="lagging-bell"
          className="size-4 text-[var(--text-secondary)] transition-colors duration-200 motion-reduce:transition-none in-[[data-slot=card]:has(button:hover,_button:focus-visible)]:text-[var(--accent-text)]"
        />
        <CardTitle as="h2" className="text-base">
          {team ? `${team.teamName} geride` : anyTeam ? "Bütün ekipler tamamladı" : "Ekip yok"}
        </CardTitle>
        <CardDescription className="text-[var(--text-primary)]">
          {team
            ? `${percentText(team.completion)} tamamlandı, ${team.completion.remaining} görev kalan.${remind ? " Bekleyenlere bildirim gönderebilirsin." : ""}`
            : anyTeam
              ? "Geride kalan ekip yok."
              : "Bu seçimde ekibi olan görev yok."}
        </CardDescription>
      </CardHeader>
      {/* The reminder button aligns itself right from sm up; in this card it starts at the left. */}
      {remind && (
        <CardContent
          className={cn(
            "sm:[&>div]:items-start",
            "[&_button]:transition-colors [&_button]:duration-200 motion-reduce:[&_button]:transition-none",
            "[&_button:hover]:border-[var(--accent-default)] [&_button:hover]:bg-[var(--accent-default)] [&_button:hover]:text-[var(--text-on-accent)]",
            "[&_button:focus-visible]:border-[var(--accent-default)] [&_button:focus-visible]:bg-[var(--accent-default)] [&_button:focus-visible]:text-[var(--text-on-accent)]",
          )}
        >
          {remind}
        </CardContent>
      )}
    </Card>
  );
}

function TeamNameLink({ team, href, participants }: { team: TeamCompletionSummary; href: string; participants: number }) {
  return (
    // Efe rev35: the team opens the one-team detail page (/ilerleme/ekip), keeping the period and sprint.
    <Link
      href={href}
      aria-label={`${team.teamName} ekip detayı, ${percentText(team.completion)} tamamlandı`}
      // Stretched link (Efe, 23 Ara): ::after covers the row or block, so any spot opens the detail; still one real <a>.
      className="group inline-flex min-h-11 items-center gap-1.5 font-semibold outline-none after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--accent-default)]"
    >
      <span className="min-w-0">
        <span className="block">{team.teamName}</span>
        <span className="block text-xs font-normal text-[var(--text-secondary)]">{participants} katılımcı</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-[var(--text-secondary)]" />
    </Link>
  );
}

function RateBadge({ percent }: { percent: number | null }) {
  if (percent === null) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <Badge variant={teamRateBadgeVariant(percent)} title={teamRateLabel(percent)}>
      %{percent}
    </Badge>
  );
}

function ChartLegend() {
  return (
    <ul className="flex flex-wrap gap-4 text-sm text-[var(--text-secondary)]" aria-hidden="true">
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-[var(--accent-default)]" />
        Tamamlanan
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-[var(--bg-beige)]" />
        Kalan
      </li>
    </ul>
  );
}
