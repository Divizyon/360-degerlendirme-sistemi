"use client";

// Değerlendirme takibi team page (Efe, 21 Ara): the "Katılımcı bazında tamamlanma" table of one
// team, moved here from the /ilerleme page (which got too long). Same data and loader as
// /ilerleme; the team is picked from `participantsByTeam` by its key (teamFilterKey).

import { ArrowLeft, SearchX, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

import {
  COMPLETION_STATUS_FILTER_LABELS,
  EMPTY_PARTICIPANT_FILTERS,
  filterParticipantCompletion,
  hasActiveParticipantFilters,
  hasUnsubmittedParticipantTasks,
  splitRaterTypeCompletion,
  type CompletionStatusFilter,
  type OverallCompletionData,
  type ParticipantCompletionFilters,
  type ParticipantTeamGroup,
} from "./completion";
import { bulkReminderPeriodIds, personReminderPeriodIds } from "./iteration-completion";
import { formatReminderDateTime } from "./reminders";
import { SendBulkReminderButton, type BulkReminderFeedback } from "./send-bulk-reminder-button";
import { SendReminderButton } from "./send-reminder-button";
import { findParticipationTeam, participationPath } from "./team-progress";

export function TeamProgressView({ data, teamKey }: { data: OverallCompletionData; teamKey: string }) {
  const found = findParticipationTeam(data, teamKey);
  const period = data.selectedPeriod;
  if (!found || !period) return null;
  const { team, group } = found;
  const { completion } = team;

  // 049: reminders go to the open evaluations (one period, or those of the program period).
  const reminderPeriodIds = bulkReminderPeriodIds(data);
  const canSendReminder = reminderPeriodIds.length > 0;

  return (
    <section className="space-y-6" aria-labelledby="team-progress-heading">
      <div className="space-y-3">
        <Link
          href={participationPath(period.id)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Değerlendirme takibi
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="team-progress-heading">{team.teamName}</h1>
          {completion.percent !== null && (
            <Badge variant="neutral">
              %{completion.percent} ({completion.completed}/{completion.assigned})
            </Badge>
          )}
        </div>
        <p className="max-w-[65ch] text-sm text-muted-foreground">
          {period.title} · Her kişinin tamamladığı ve tamamlamadığı değerlendirmeler, türleriyle
          birlikte listelenir. Aynı türde birden fazla görev varsa sayısı parantez içinde yazılır.
        </p>
      </div>

      <TeamParticipantSection
        group={group}
        teamKey={teamKey}
        teamName={team.teamName}
        periodId={reminderPeriodIds}
        canSendReminder={canSendReminder}
        reminderTargetsOf={(person) => personReminderPeriodIds(person, data)}
      />
    </section>
  );
}

const STATUS_FILTERS: readonly CompletionStatusFilter[] = ["all", "completed", "not_completed"];

/** Moved from the /ilerleme page: filters (no team filter) and the participant table of one team. */
function TeamParticipantSection({
  group,
  teamKey,
  teamName,
  periodId,
  reminderTargetsOf,
  canSendReminder,
}: {
  group: ParticipantTeamGroup | null;
  teamKey: string;
  teamName: string;
  /** Open periods the team reminder goes to (049: several in a program period). */
  periodId: readonly string[];
  /** Open periods one person's reminder goes to. */
  reminderTargetsOf: (person: { userId: string }) => string[];
  canSendReminder: boolean;
}) {
  const [filters, setFilters] = useState<ParticipantCompletionFilters>(EMPTY_PARTICIPANT_FILTERS);
  const feedbackKey = periodId.join(",");
  const [bulkFeedback, setBulkFeedback] = useState<
    (BulkReminderFeedback & { periodId: string }) | null
  >(null);
  const activeBulkFeedback = bulkFeedback?.periodId === feedbackKey ? bulkFeedback : null;
  const participants =
    group === null ? [] : (filterParticipantCompletion([group], filters)[0]?.participants ?? []);
  const filtersActive = hasActiveParticipantFilters(filters);
  const hasEligibleParticipant = group?.participants.some(hasUnsubmittedParticipantTasks) ?? false;

  function updateFilters(patch: Partial<ParticipantCompletionFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  if (group === null || group.participants.length === 0) {
    return (
      <EmptyState
        icon={<Users />}
        titleAs="h2"
        title="Listelenecek katılımcı yok"
        description="Bu ekipte değerlendirme görevi atanmış katılımcı bulunmuyor."
      />
    );
  }

  return (
    <section className="space-y-4" aria-label={`${teamName} katılımcıları`}>
      {canSendReminder && hasEligibleParticipant && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Hatırlatma yalnız {teamName} ekibinde bekleyen görevi olanlara gider.
            </p>
            {/* Only this team; the server picks the people from the team key (Efe rev47). */}
            <SendBulkReminderButton
              periodId={periodId}
              team={{ key: teamKey, name: teamName }}
              ariaLabel={`Hepsine hatırlat: ${teamName} ekibinde bekleyen görevi olanlara`}
              onFeedback={(next) =>
                setBulkFeedback(next ? { ...next, periodId: feedbackKey } : null)
              }
            />
          </div>
          {activeBulkFeedback && (
            <StatusMessage variant={activeBulkFeedback.kind} className="w-full">
              {activeBulkFeedback.message}
            </StatusMessage>
          )}
        </div>
      )}

      <div
        role="search"
        aria-label="Katılımcı filtreleri"
        className="grid gap-4 sm:grid-cols-2"
      >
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

        <fieldset className="space-y-1.5 sm:col-span-2">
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
          {participants.length} katılımcı gösteriliyor
        </p>
        {filtersActive && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY_PARTICIPANT_FILTERS)}>
            Filtreleri temizle
          </Button>
        )}
      </div>

      {participants.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          titleAs="h2"
          title="Filtreye uyan katılımcı yok"
          description="Filtreleri değiştirin ya da temizleyin."
        />
      ) : (
        <Card>
          <CardContent>
            <Table>
              <TableCaption className="sr-only">
                {teamName} katılımcılarının tür bazında tamamlanma durumu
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
                {participants.map((participant) => {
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
