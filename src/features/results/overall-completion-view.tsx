"use client";

import { ArrowDown, ArrowUp, CircleCheck, Clock, ListChecks } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatIstanbulDateTime } from "@/features/period/date-time";
import { selectClassName } from "@/features/period/form-styles";
import { Donut } from "@/components/ui-kit/donut";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ProgressRing } from "@/components/ui-kit/progress-ring";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import {
  hasUnsubmittedParticipantTasks,
  isBelowFullCompletion,
  sortTeamCompletionRates,
  teamFilterKey,
  type OverallCompletionData,
  type TeamCompletionSummary,
  type TeamSortDirection,
} from "./completion";
import {
  listPendingPeople,
  RATER_TYPE_CHART_COLORS,
  sumCompletionByRaterType,
} from "./completion-overview";
import {
  bulkReminderPeriodIds,
  EMPTY_ITERATION_DESCRIPTION,
  EMPTY_ITERATION_MESSAGE,
  personReminderPeriodIds,
} from "./iteration-completion";
import { SendBulkReminderButton } from "./send-bulk-reminder-button";
import { SendReminderButton } from "./send-reminder-button";
import { teamDetailPath } from "./team-detail";

export function OverallCompletionView({
  data,
  viewTabs,
}: {
  data: OverallCompletionData;
  viewTabs?: React.ReactNode;
}) {
  const router = useRouter();
  const {
    periods,
    selectedPeriod,
    completion,
    teamCompletions,
    participantsByTeam,
    activity,
  } = data;

  const description = data.scope
    ? "Seçili program dönemindeki bütün değerlendirme görevlerinin anlık tamamlanma durumu."
    : "Seçili dönemdeki değerlendirme görevlerinin anlık tamamlanma durumu.";

  function goToPeriod(nextPeriodId: string) {
    router.push(`/ilerleme?donem=${encodeURIComponent(nextPeriodId)}`);
  }

  // 049 (EK 1): a program period without evaluations is listed; it shows an empty state.
  if (selectedPeriod && !completion && data.scope) {
    return (
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <PageHeader
          title="Değerlendirme takibi"
          titleId="overall-completion-heading"
          description={description}
          actions={<PeriodPicker periods={periods} selectedId={selectedPeriod.id} onSelect={goToPeriod} />}
        />
        {viewTabs}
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
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <PageHeader
          title="Değerlendirme takibi"
          titleId="overall-completion-heading"
          description={description}
        />

        {viewTabs}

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

  const byRaterType = sumCompletionByRaterType(participantsByTeam);
  const pendingPeople = listPendingPeople(participantsByTeam);
  // 049: reminders go to the open evaluations (one period, or those of the program period).
  const reminderPeriodIds = bulkReminderPeriodIds(data);
  const canSendReminder = reminderPeriodIds.length > 0;
  const reminderTargetsOf = (person: { userId: string }) => personReminderPeriodIds(person, data);
  const doneByRelation = byRaterType.reduce((sum, item) => sum + item.completed, 0);
  const hasEligibleParticipant = participantsByTeam.some((group) =>
    group.participants.some(hasUnsubmittedParticipantTasks),
  );

  return (
    <section className="space-y-6" aria-labelledby="overall-completion-heading">
      <PageHeader
        title="Değerlendirme takibi"
        titleId="overall-completion-heading"
        description={description}
        actions={
          <>
            <PeriodPicker periods={periods} selectedId={selectedPeriod.id} onSelect={goToPeriod} />
            {/* Period-wide reminder; a team page reminds only its team (Efe, 21 Ara). */}
            {canSendReminder && hasEligibleParticipant && <SendBulkReminderButton periodId={reminderPeriodIds} />}
          </>
        }
      />

      {viewTabs}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-wrap items-center gap-8">
            <ProgressRing
              percent={completion.percent ?? 0}
              label="Değerlendirme tamamlama oranı"
            >
              <div>
                <p className="font-heading text-display font-semibold tabular-nums">
                  {completion.percent === null ? "—" : `%${completion.percent}`}
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {completion.completed}/{completion.assigned} görev
                </p>
              </div>
            </ProgressRing>

            <div className="min-w-[260px] flex-1 space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <CardTitle as="h2" className="text-xl">
                    {selectedPeriod.title}
                  </CardTitle>
                  <Badge variant={selectedPeriod.status === "active" ? "info" : "neutral"}>
                    {selectedPeriod.statusLabel}
                  </Badge>
                </div>
                <CardDescription>
                  {formatIstanbulDateTime(selectedPeriod.startsAt)}
                  {selectedPeriod.endsAt ? ` → ${formatIstanbulDateTime(selectedPeriod.endsAt)}` : ""}
                </CardDescription>
                {completion.percent === null && (
                  <p className="mt-2 text-sm font-medium text-muted-foreground">
                    {SYSTEM_MESSAGES.noAssignments}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <KpiCard variant="inset" label="Atanan görev" value={completion.assigned} icon={<ListChecks />} tone="accent" />
                <KpiCard
                  variant="inset"
                  label="Tamamlanan görev"
                  value={completion.completed}
                  icon={<CircleCheck />}
                  tone="success"
                />
                <KpiCard variant="inset" label="Kalan görev" value={completion.remaining} icon={<Clock />} tone="info" />
              </div>
            </div>
          </CardContent>
        </Card>

        <PeriodClockCard
          isActive={selectedPeriod.status === "active"}
          endsAt={data.scope ? (data.scope.primaryEndsAt ?? undefined) : selectedPeriod.endsAt}
          remaining={completion.remaining}
          activity={activity}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {teamCompletions.length > 0 ? (
            <TeamCompletionSection teams={teamCompletions} periodId={selectedPeriod.id} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle as="h2">Ekip bazında tamamlama</CardTitle>
                <CardDescription>Henüz veri yok.</CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>

        <div className="grid content-start gap-5">
          <Card>
            <CardHeader>
              <CardTitle as="h2">İlişki türüne göre</CardTitle>
              <CardDescription>Tamamlanan / atanan görevler</CardDescription>
            </CardHeader>
            <CardContent>
              {byRaterType.length === 0 ? (
                <p className="text-sm text-muted-foreground">Henüz veri yok.</p>
              ) : (
                <div className="flex flex-wrap items-center gap-5">
                  <Donut
                    size={130}
                    strokeWidth={18}
                    label="İlişki türüne göre tamamlanan görevler"
                    segments={byRaterType.map((item) => ({
                      label: item.label,
                      value: item.completed,
                      color: RATER_TYPE_CHART_COLORS[item.raterType],
                    }))}
                  >
                    <div>
                      <p className="font-heading text-xl font-semibold tabular-nums">{doneByRelation}</p>
                      <p className="text-xs text-muted-foreground">tamam</p>
                    </div>
                  </Donut>
                  <ul className="grid min-w-40 flex-1 gap-2.5">
                    {byRaterType.map((item) => (
                      <li key={item.raterType}>
                        <div className="flex justify-between gap-2 text-sm">
                          <span>{item.label}</span>
                          <span className="font-semibold tabular-nums">
                            {item.completed}/{item.total}
                          </span>
                        </div>
                        <MeterBar
                          size="sm"
                          className="mt-1"
                          percent={(item.completed / item.total) * 100}
                          color={RATER_TYPE_CHART_COLORS[item.raterType]}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle as="h2">Bekleyenler</CardTitle>
              <CardDescription>Henüz tamamlanmamış görevi olanlar</CardDescription>
            </CardHeader>
            <CardContent>
              {pendingPeople.length === 0 ? (
                <p className="text-sm text-muted-foreground">Bekleyen görev yok.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-default)]">
                  {pendingPeople.map((person) => (
                    <li key={person.userId} className="flex items-center gap-3 py-2.5">
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--bg-card)] text-xs font-semibold"
                      >
                        {initialsOf(person.userName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{person.userName}</p>
                        <p className="text-xs text-muted-foreground">
                          {person.teamName} · {person.remaining} görev bekliyor
                        </p>
                      </div>
                      {canSendReminder && person.canRemind && reminderTargetsOf(person).length > 0 && (
                        <SendReminderButton
                          periodId={reminderTargetsOf(person)}
                          userId={person.userId}
                          userName={person.userName}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

/** Period choice in the header: buttons for up to four, a select for more. */
function PeriodPicker({
  periods,
  selectedId,
  onSelect,
}: {
  periods: OverallCompletionData["periods"];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return periods.length <= 4 ? (
    <div
      role="group"
      aria-label="Dönem"
      className={SEGMENTED_RAIL_CLASS}
    >
      {periods.map((period) => {
        const selected = period.id === selectedId;
        return (
          <button
            key={period.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(period.id)}
            className={cn(
              "cursor-pointer rounded-[var(--radius-button)] px-3.5 py-1.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
              selected
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--accent-default)_18%,transparent)] hover:text-[var(--text-primary)]",
            )}
          >
            {period.title}
            <small className="block text-[11px] font-medium text-[var(--text-secondary)]">
              {period.statusLabel}
            </small>
          </button>
        );
      })}
    </div>
  ) : (
    <div className="space-y-1.5">
      <label htmlFor="period-select" className="block text-sm font-medium">
        Dönem
      </label>
      <select
        id="period-select"
        value={selectedId}
        onChange={(event) => onSelect(event.target.value)}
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

const WEEKDAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"] as const;

/** Dark card (prototype): days left, and tasks completed on each of the last 7 days. */
function PeriodClockCard({
  isActive,
  endsAt,
  remaining,
  activity,
}: {
  isActive: boolean;
  endsAt?: string;
  remaining: number;
  activity?: OverallCompletionData["activity"];
}) {
  const days = activity?.lastSevenDays ?? [];
  const max = Math.max(1, ...days.map((day) => day.count));
  const daysLeft = activity?.daysLeft ?? null;

  return (
    <section
      aria-label="Dönem süresi ve son 7 gün"
      className="relative overflow-hidden rounded-[var(--radius-card)] bg-[var(--bg-dark-card)] p-5 text-[var(--text-on-dark-card)]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 size-44 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent-default)_35%,transparent),transparent_70%)]"
      />
      <p className="text-sm text-[var(--text-on-dark-card)]/70">
        {isActive ? "Dönemin bitmesine" : "Dönem tamamlandı"}
      </p>
      <p className="my-1.5 font-heading text-[2.9rem] leading-none font-semibold text-[var(--accent-on-inverse)] tabular-nums">
        {isActive ? (daysLeft === null ? "—" : `${daysLeft} gün`) : "✓"}
      </p>
      <p className="mb-5 text-sm text-[var(--text-on-dark-card)]/70">
        {isActive
          ? `${endsAt ? formatIstanbulDateTime(endsAt) : "—"} · ${remaining} görev bekliyor`
          : "Dönemin görevleri kapandı"}
      </p>
      <p className="mb-2 text-sm text-[var(--text-on-dark-card)]/70">Son 7 gün · tamamlanan</p>
      {days.length === 0 ? (
        <p className="text-sm text-[var(--text-on-dark-card)]/70">Henüz veri yok.</p>
      ) : (
        <ul className="flex h-20 items-end gap-2">
          {days.map((day, index) => {
            const weekday = WEEKDAY_SHORT[new Date(`${day.date}T00:00:00Z`).getUTCDay()];
            const isToday = index === days.length - 1;
            return (
              <li key={day.date} className="flex-1 text-center" title={`${weekday}: ${day.count} görev`}>
                <span className="sr-only">
                  {weekday}: {day.count} görev
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "block rounded-[var(--radius-button)]",
                    isToday
                      ? "bg-[var(--accent-default)]"
                      : "bg-[color-mix(in_srgb,var(--accent-default)_35%,transparent)]",
                  )}
                  style={{ height: `${8 + (day.count / max) * 48}px` }}
                />
                <span aria-hidden="true" className="mt-1 block text-[10px] text-[var(--text-on-dark-card)]/60">
                  {weekday}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** "Ada Katılımcı" -> "AK" for the small avatar circle. */
function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr"))
    .join("");
}

function TeamCompletionSection({
  teams,
  periodId,
}: {
  teams: readonly TeamCompletionSummary[];
  /** Selected (program) period, carried to the team detail page. */
  periodId: string;
}) {
  const router = useRouter();
  const [sortDirection, setSortDirection] = useState<TeamSortDirection>("asc");
  const sortedTeams = sortTeamCompletionRates(teams, sortDirection);

  return (
    <Card>
      <section aria-labelledby="team-completion-heading" className="space-y-4">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle as="h2" id="team-completion-heading">
              Ekip bazında tamamlama oranları
            </CardTitle>
            <CardDescription>Her görev değerlendirmeyi yapacak kişinin ekibine sayılır.</CardDescription>
          </div>

          <div
            className={SEGMENTED_RAIL_CLASS}
            role="group"
            aria-label="Ekip tamamlama oranı sıralaması"
          >
            <button
              type="button"
              aria-pressed={sortDirection === "asc"}
              onClick={() => setSortDirection("asc")}
              className={segmentedButtonClass(sortDirection === "asc")}
            >
              <ArrowUp className="size-3.5" aria-hidden="true" />
              Düşükten yükseğe
            </button>
            <button
              type="button"
              aria-pressed={sortDirection === "desc"}
              onClick={() => setSortDirection("desc")}
              className={segmentedButtonClass(sortDirection === "desc")}
            >
              <ArrowDown className="size-3.5" aria-hidden="true" />
              Yüksekten düşüğe
            </button>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableCaption className="sr-only">
              Ekip bazında değerlendirme tamamlama oranları
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Ekip</TableHead>
                <TableHead scope="col" className="w-[38%]">
                  İlerleme
                </TableHead>
                <TableHead scope="col" numeric>
                  Tamamlanan / Atanan
                </TableHead>
                <TableHead scope="col" numeric>
                  Tamamlama Oranı
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedTeams.map((team) => {
                const { percent, completed, assigned } = team.completion;
                const belowFull = isBelowFullCompletion(team.completion);
                const href = teamDetailPath(teamFilterKey(team.teamId), periodId, undefined, "ilerleme");
                return (
                  // Efe (21 Ara): the whole row opens the team detail (Genel bakış content, /ilerleme/ekip); the name link is the
                  // keyboard / screen reader target, the row click is a mouse shortcut.
                  <TableRow
                    key={team.teamId ?? "unassigned"}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell className="font-semibold whitespace-nowrap">
                      <Link
                        href={href}
                        onClick={(event) => event.stopPropagation()}
                        className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--bg-card)] text-[10.5px] font-semibold"
                        >
                          {initialsOf(team.teamName)}
                        </span>
                        {team.teamName}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {percent === null ? (
                        <span className="text-sm text-muted-foreground">—</span>
                      ) : (
                        <MeterBar
                          size="lg"
                          percent={percent}
                          color={belowFull ? undefined : "var(--status-success-fg)"}
                        />
                      )}
                    </TableCell>
                    <TableCell numeric>
                      {percent === null ? "—" : `${completed}/${assigned}`}
                    </TableCell>
                    <TableCell numeric>
                      {percent === null ? (
                        <Badge variant="neutral">
                          {SYSTEM_MESSAGES.noAssignments}
                        </Badge>
                      ) : (
                        <Badge variant={teamRateBadgeVariant(percent)}>
                          %{percent}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </section>
    </Card>
  );
}

/** Prototype rate badge: %100 green, below %60 red, otherwise beige (warning). */
export function teamRateBadgeVariant(percent: number): "success" | "error" | "warning" {
  if (percent >= 100) return "success";
  if (percent < 60) return "error";
  return "warning";
}

/**
 * Ekip kartı rozetinin adı (360#205): görev durumlarıyla (Bekliyor, Devam ediyor, Tamamlandı, Süresi geçti)
 * karışmasın diye farklı adlar. Eşikler ve renkler teamRateBadgeVariant ile aynı.
 */
export function teamRateLabel(percent: number): "Hepsi tamam" | "İyi gidiyor" | "Düşük" {
  if (percent >= 100) return "Hepsi tamam";
  if (percent < 60) return "Düşük";
  return "İyi gidiyor";
}
