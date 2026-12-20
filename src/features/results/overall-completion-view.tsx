"use client";

import { ArrowDown, ArrowUp, CircleCheck, Clock, ListChecks, SearchX, Users } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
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
import { isRaterType, RATER_TYPE_LABELS, RATER_TYPES } from "@/lib/rater-types";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import {
  COMPLETION_STATUS_FILTER_LABELS,
  EMPTY_PARTICIPANT_FILTERS,
  filterParticipantCompletion,
  hasActiveParticipantFilters,
  hasUnsubmittedParticipantTasks,
  isBelowFullCompletion,
  sortTeamCompletionRates,
  splitRaterTypeCompletion,
  teamFilterKey,
  type CompletionStatusFilter,
  type ParticipantCompletionFilters,
  type ParticipantTeamGroup,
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
import { formatReminderDateTime } from "./reminders";
import {
  SendBulkReminderButton,
  type BulkReminderFeedback,
} from "./send-bulk-reminder-button";
import { SendReminderButton } from "./send-reminder-button";

export function OverallCompletionView({
  data,
}: {
  data: OverallCompletionData;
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
          title="Katılım takibi"
          titleId="overall-completion-heading"
          description={description}
          actions={<PeriodPicker periods={periods} selectedId={selectedPeriod.id} onSelect={goToPeriod} />}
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
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <PageHeader
          title="Katılım takibi"
          titleId="overall-completion-heading"
          description={description}
        />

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

  return (
    <section className="space-y-6" aria-labelledby="overall-completion-heading">
      <PageHeader
        title="Katılım takibi"
        titleId="overall-completion-heading"
        description={description}
        actions={
          <PeriodPicker periods={periods} selectedId={selectedPeriod.id} onSelect={goToPeriod} />
        }
      />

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
                <KpiCard variant="inset" label="Atanan" value={completion.assigned} icon={<ListChecks />} tone="accent" />
                <KpiCard
                  variant="inset"
                  label="Tamamlanan"
                  value={completion.completed}
                  icon={<CircleCheck />}
                  tone="success"
                />
                <KpiCard variant="inset" label="Kalan" value={completion.remaining} icon={<Clock />} tone="info" />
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
            <TeamCompletionSection teams={teamCompletions} />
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

      {completion.assigned > 0 && (
        <ParticipantCompletionSection
          periodId={reminderPeriodIds}
          reminderTargetsOf={reminderTargetsOf}
          canSendReminder={canSendReminder}
          groups={participantsByTeam}
        />
      )}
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
}: {
  teams: readonly TeamCompletionSummary[];
}) {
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
                return (
                  <TableRow key={team.teamId ?? "unassigned"}>
                    <TableCell className="font-semibold whitespace-nowrap">
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--bg-card)] text-[10.5px] font-semibold"
                        >
                          {initialsOf(team.teamName)}
                        </span>
                        {team.teamName}
                      </span>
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

const STATUS_FILTERS: readonly CompletionStatusFilter[] = ["all", "completed", "not_completed"];

function ParticipantCompletionSection({
  periodId,
  reminderTargetsOf,
  canSendReminder,
  groups,
}: {
  /** Open periods the bulk reminder goes to (049: several in a program period). */
  periodId: readonly string[];
  /** Open periods one person's reminder goes to. */
  reminderTargetsOf: (person: { userId: string }) => string[];
  canSendReminder: boolean;
  groups: readonly ParticipantTeamGroup[];
}) {
  const [filters, setFilters] = useState<ParticipantCompletionFilters>(EMPTY_PARTICIPANT_FILTERS);
  const feedbackKey = periodId.join(",");
  const [bulkFeedback, setBulkFeedback] = useState<
    (BulkReminderFeedback & { periodId: string }) | null
  >(null);
  const activeBulkFeedback = bulkFeedback?.periodId === feedbackKey ? bulkFeedback : null;
  const filteredGroups = filterParticipantCompletion(groups, filters);
  const shownCount = filteredGroups.reduce((sum, group) => sum + group.participants.length, 0);
  const filtersActive = hasActiveParticipantFilters(filters);
  const hasEligibleParticipant = groups.some((group) =>
    group.participants.some(hasUnsubmittedParticipantTasks),
  );

  function updateFilters(patch: Partial<ParticipantCompletionFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  return (
    <section
      className="space-y-4"
      aria-labelledby="participant-completion-heading"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4 sm:flex-nowrap">
          <div className="min-w-0">
            <h2 id="participant-completion-heading">
              Katılımcı bazında tamamlanma
            </h2>
            <p className="max-w-[65ch] text-sm text-muted-foreground">
              Her kişinin tamamladığı ve tamamlamadığı değerlendirmeler, türleriyle birlikte ekip
              bazında listelenir. Aynı türde birden fazla görev varsa sayısı parantez içinde yazılır.
            </p>
          </div>
          {canSendReminder && hasEligibleParticipant && (
            <SendBulkReminderButton
              periodId={periodId}
              onFeedback={(next) =>
                setBulkFeedback(next ? { ...next, periodId: feedbackKey } : null)
              }
            />
          )}
        </div>

        {activeBulkFeedback && (
          <StatusMessage variant={activeBulkFeedback.kind} className="w-full">
            {activeBulkFeedback.message}
          </StatusMessage>
        )}
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Users />}
          titleAs="h3"
          title="Listelenecek katılımcı yok"
          description="Bu dönemde değerlendirme görevi atanmış katılımcı bulunmuyor."
        />
      ) : (
        <>
          <div
            role="search"
            aria-label="Katılımcı filtreleri"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="space-y-1.5">
              <label htmlFor="filter-team" className="block text-sm font-semibold">
                Ekip
              </label>
              <select
                id="filter-team"
                value={filters.teamKey ?? ""}
                onChange={(event) => updateFilters({ teamKey: event.target.value || null })}
                className={selectClassName}
              >
                <option value="">Tüm ekipler</option>
                {groups.map((group) => (
                  <option key={teamFilterKey(group.teamId)} value={teamFilterKey(group.teamId)}>
                    {group.teamName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="filter-person" className="block text-sm font-semibold">
                Kişi
              </label>
              <Input
                id="filter-person"
                type="search"
                placeholder="İsimle ara"
                value={filters.personQuery}
                onChange={(event) => updateFilters({ personQuery: event.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="filter-rater-type" className="block text-sm font-semibold">
                Değerlendirme türü
              </label>
              <select
                id="filter-rater-type"
                value={filters.raterType ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  updateFilters({ raterType: isRaterType(value) ? value : null });
                }}
                className={selectClassName}
              >
                <option value="">Tüm türler</option>
                {RATER_TYPES.map((raterType) => (
                  <option key={raterType} value={raterType}>
                    {RATER_TYPE_LABELS[raterType]}
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <legend className="mb-1.5 text-sm font-semibold">Tamamlanma durumu</legend>
              <div className="flex flex-wrap items-center gap-2">
                {STATUS_FILTERS.map((status) => (
                  <Chip
                    key={status}
                    selected={filters.status === status}
                    onClick={() => updateFilters({ status })}
                  >
                    {COMPLETION_STATUS_FILTER_LABELS[status]}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground tabular-nums">
              {shownCount} katılımcı gösteriliyor
            </p>
            {filtersActive && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilters(EMPTY_PARTICIPANT_FILTERS)}
              >
                Filtreleri temizle
              </Button>
            )}
          </div>

          {filteredGroups.length === 0 ? (
            <EmptyState
              icon={<SearchX />}
              titleAs="h3"
              title="Filtreye uyan katılımcı yok"
              description="Filtreleri değiştirin ya da temizleyin."
            />
          ) : (
            <div className="space-y-4">
              {filteredGroups.map((group) => (
                <Card key={teamFilterKey(group.teamId)}>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                    <CardTitle>{group.teamName}</CardTitle>
                    {group.completion.percent !== null && (
                      <Badge variant="neutral">
                        %{group.completion.percent} ({group.completion.completed}/
                        {group.completion.assigned})
                      </Badge>
                    )}
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableCaption className="sr-only">
                        {group.teamName} katılımcılarının tür bazında tamamlanma durumu
                      </TableCaption>
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">Katılımcı</TableHead>
                          <TableHead scope="col">Tamamlanan</TableHead>
                          <TableHead scope="col">Tamamlanmayan</TableHead>
                          <TableHead scope="col" numeric className="whitespace-normal">
                            Gönderilen / Toplam
                          </TableHead>
                          <TableHead scope="col">Son hatırlatma</TableHead>
                          {canSendReminder && (
                            <TableHead scope="col" numeric className="w-px whitespace-nowrap">
                              İşlem
                            </TableHead>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {group.participants.map((participant) => {
                          const split = splitRaterTypeCompletion(participant.byRaterType);
                          return (
                            <TableRow key={participant.userId}>
                              <TableCell className="font-medium whitespace-normal">
                                {participant.userName}
                              </TableCell>
                              <TableCell className="max-w-48 whitespace-normal">
                                <RaterTypeList items={split.completed} />
                              </TableCell>
                              <TableCell className="max-w-48 whitespace-normal">
                                <RaterTypeList items={split.notCompleted} />
                              </TableCell>
                              <TableCell numeric>
                                {participant.completed}/{participant.total}
                              </TableCell>
                              <TableCell className="tabular-nums text-sm text-muted-foreground whitespace-normal">
                                {formatReminderDateTime(participant.lastRemindedAt)}
                              </TableCell>
                              {canSendReminder && (
                                <TableCell numeric className="w-px whitespace-nowrap">
                                  {participant.hasPendingParticipantTasks &&
                                  reminderTargetsOf(participant).length > 0 ? (
                                    <SendReminderButton
                                      periodId={reminderTargetsOf(participant)}
                                      userId={participant.userId}
                                      userName={participant.userName}
                                    />
                                  ) : (
                                    "—"
                                  )}
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Relation names in a table cell, one per line; "—" when the list is empty. */
function RaterTypeList({ items }: { items: readonly string[] }) {
  if (items.length === 0) return "—";
  return (
    <ul className="space-y-0.5 text-sm">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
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
