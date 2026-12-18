"use client";

import { SearchX, Users } from "lucide-react";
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
import { selectClassName } from "@/features/period/form-styles";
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

  if (!selectedPeriod || !completion) {
    return (
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <div>
          <h1 id="overall-completion-heading">
            Değerlendirme İlerlemesi
          </h1>
          <p className="text-sm text-muted-foreground">
            Program genelindeki değerlendirme tamamlanma oranlarını dönem bazında takip edin.
          </p>
        </div>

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

  return (
    <section className="space-y-6" aria-labelledby="overall-completion-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="overall-completion-heading">
            Değerlendirme İlerlemesi
          </h1>
          <p className="text-sm text-muted-foreground">
            Program genelindeki değerlendirme tamamlanma oranlarını dönem bazında takip edin.
          </p>
        </div>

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
      </div>

      <Card>
        <CardHeader>
          <CardTitle as="h2">{selectedPeriod.title}</CardTitle>
          <CardDescription>
            Durum: {selectedPeriod.statusLabel}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {completion.percent === null ? (
            <p className="text-base font-medium text-muted-foreground">
              {SYSTEM_MESSAGES.noAssignments}
            </p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <p className="font-heading text-display font-semibold tabular-nums">
                  %{completion.percent}
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {completion.completed}/{completion.assigned} görev
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="Değerlendirme tamamlama oranı"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completion.percent}
                className="h-3 w-full overflow-hidden rounded bg-muted"
              >
                <div
                  className="h-full bg-foreground transition-all"
                  style={{ width: `${completion.percent}%` }}
                />
              </div>
            </div>
          )}

          <dl className="grid grid-cols-3 gap-4 border-t pt-4">
            <div>
              <dt className="text-xs text-muted-foreground">Atanan</dt>
              <dd className="text-h3 font-semibold tabular-nums">
                {completion.assigned}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tamamlanan</dt>
              <dd className="text-h3 font-semibold tabular-nums">
                {completion.completed}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Kalan</dt>
              <dd className="text-h3 font-semibold tabular-nums">
                {completion.remaining}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {teamCompletions.length > 0 && (
        <TeamCompletionSection teams={teamCompletions} />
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

function TeamCompletionSection({
  teams,
}: {
  teams: readonly TeamCompletionSummary[];
}) {
  const [sortDirection, setSortDirection] = useState<TeamSortDirection>("asc");
  const sortedTeams = sortTeamCompletionRates(teams, sortDirection);

  return (
    <section
      className="space-y-4"
      aria-labelledby="team-completion-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="team-completion-heading"
          >
            Ekip bazında tamamlama oranları
          </h2>
          <p className="text-sm text-muted-foreground">
            Her görev değerlendirmeyi yapacak kişinin ekibine sayılır.
          </p>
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
      </div>

      <Card>
        <CardContent>
          <Table>
            <TableCaption className="sr-only">
              Ekip bazında değerlendirme tamamlama oranları
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Ekip</TableHead>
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
      </Card>
    </section>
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
