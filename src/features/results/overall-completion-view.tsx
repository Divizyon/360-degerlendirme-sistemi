"use client";

import { CircleCheck, Clock, ListChecks, SearchX, Users } from "lucide-react";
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
import { Donut } from "@/features/ui-kit/donut";
import { KpiCard } from "@/features/ui-kit/kpi-card";
import { MeterBar } from "@/features/ui-kit/meter-bar";
import { PageHeader } from "@/features/ui-kit/page-header";
import { ProgressRing } from "@/features/ui-kit/progress-ring";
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
  } = data;

  const description =
    "Seçili dönemdeki değerlendirme görevlerinin anlık tamamlanma durumu.";

  if (!selectedPeriod || !completion) {
    return (
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <PageHeader
          title="Değerlendirme İlerlemesi"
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

  function handlePeriodChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const nextPeriodId = event.target.value;
    router.push(`/ilerleme?donem=${encodeURIComponent(nextPeriodId)}`);
  }

  const byRaterType = sumCompletionByRaterType(participantsByTeam);
  const pendingPeople = listPendingPeople(participantsByTeam);

  return (
    <section className="space-y-6" aria-labelledby="overall-completion-heading">
      <PageHeader
        title="Değerlendirme İlerlemesi"
        titleId="overall-completion-heading"
        description={description}
        actions={
          <div className="space-y-1.5">
            <label htmlFor="period-select" className="block text-sm font-medium">
              Dönem
            </label>
            <select
              id="period-select"
              value={selectedPeriod.id}
              onChange={handlePeriodChange}
              className={cn(selectClassName, "min-w-56")}
            >
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.title} ({period.statusLabel})
                </option>
              ))}
            </select>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className={cn(byRaterType.length > 0 ? "lg:col-span-2" : "lg:col-span-3")}>
          <CardContent className="flex flex-wrap items-center gap-8">
            {completion.percent === null ? (
              <p className="text-base font-medium text-muted-foreground">
                {SYSTEM_MESSAGES.noAssignments}
              </p>
            ) : (
              <ProgressRing percent={completion.percent} label="Değerlendirme tamamlama oranı">
                <div>
                  <p className="font-heading text-display font-semibold tabular-nums">
                    %{completion.percent}
                  </p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {completion.completed}/{completion.assigned} görev
                  </p>
                </div>
              </ProgressRing>
            )}

            <div className="min-w-[260px] flex-1 space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <CardTitle as="h2" className="text-xl">
                    {selectedPeriod.title}
                  </CardTitle>
                  <Badge variant={selectedPeriod.status === "active" ? "success" : "neutral"}>
                    {selectedPeriod.statusLabel}
                  </Badge>
                </div>
                <CardDescription>
                  Durum: {selectedPeriod.statusLabel} · Başlangıç{" "}
                  {formatIstanbulDateTime(selectedPeriod.startsAt)}
                </CardDescription>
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

        {byRaterType.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle as="h2">İlişki türüne göre</CardTitle>
              <CardDescription>Tamamlanan / atanan görevler</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-5">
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
                  <p className="font-heading text-xl font-semibold tabular-nums">
                    {byRaterType.reduce((sum, item) => sum + item.completed, 0)}
                  </p>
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
            </CardContent>
          </Card>
        )}
      </div>

      {(teamCompletions.length > 0 || completion.assigned > 0) && (
        <div className="grid gap-5 lg:grid-cols-3">
          {teamCompletions.length > 0 && (
            <div className="lg:col-span-2">
              <TeamCompletionSection teams={teamCompletions} />
            </div>
          )}
          {completion.assigned > 0 && (
            <Card className={cn("self-start", teamCompletions.length === 0 && "lg:col-span-3")}>
              <CardHeader>
                <CardTitle as="h2">Bekleyenler</CardTitle>
                <CardDescription>En çok tamamlanmamış görevi olanlar</CardDescription>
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
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {completion.assigned > 0 && (
        <ParticipantCompletionSection
          periodId={selectedPeriod.id}
          canSendReminder={selectedPeriod.status === "active"}
          groups={participantsByTeam}
        />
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
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Ekip tamamlama oranı sıralaması"
          >
            <Chip
              selected={sortDirection === "asc"}
              onClick={() => setSortDirection("asc")}
            >
              Düşükten yükseğe
            </Chip>
            <Chip
              selected={sortDirection === "desc"}
              onClick={() => setSortDirection("desc")}
            >
              Yüksekten düşüğe
            </Chip>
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
                    <TableCell className="font-medium">{team.teamName}</TableCell>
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
                        <Badge variant={belowFull ? "warning" : "success"}>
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
  canSendReminder,
  groups,
}: {
  periodId: string;
  canSendReminder: boolean;
  groups: readonly ParticipantTeamGroup[];
}) {
  const [filters, setFilters] = useState<ParticipantCompletionFilters>(EMPTY_PARTICIPANT_FILTERS);
  const [bulkFeedback, setBulkFeedback] = useState<
    (BulkReminderFeedback & { periodId: string }) | null
  >(null);
  const activeBulkFeedback = bulkFeedback?.periodId === periodId ? bulkFeedback : null;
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
                setBulkFeedback(next ? { ...next, periodId } : null)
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
                                  {participant.hasPendingParticipantTasks ? (
                                    <SendReminderButton
                                      periodId={periodId}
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
