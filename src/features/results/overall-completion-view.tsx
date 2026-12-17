"use client";

import { Users } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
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
import { selectClassName } from "@/features/period/form-styles";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import {
  hasUnsubmittedTasks,
  isBelowFullCompletion,
  sortTeamCompletionRates,
  splitRaterTypeCompletion,
  type ParticipantTeamGroup,
  type OverallCompletionData,
  type TeamCompletionSummary,
  type TeamSortDirection,
} from "./completion";
import { formatReminderDateTime } from "./reminders";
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

function ParticipantCompletionSection({
  periodId,
  canSendReminder,
  groups,
}: {
  periodId: string;
  canSendReminder: boolean;
  groups: readonly ParticipantTeamGroup[];
}) {
  return (
    <section
      className="space-y-4"
      aria-labelledby="participant-completion-heading"
    >
      <div>
        <h2 id="participant-completion-heading">
          Katılımcı bazında tamamlanma
        </h2>
        <p className="text-sm text-muted-foreground">
          Her kişinin tamamladığı ve tamamlamadığı değerlendirmeler, türleriyle birlikte ekip
          bazında listelenir. Aynı türde birden fazla görev varsa sayısı parantez içinde yazılır.
        </p>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="Listelenecek katılımcı yok"
          description="Bu dönemde değerlendirme görevi atanmış katılımcı bulunmuyor."
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <Card key={group.teamId ?? "unassigned"}>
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
                      <TableHead scope="col" numeric>
                        Gönderilen / Toplam
                      </TableHead>
                      <TableHead scope="col">Son hatırlatma</TableHead>
                      {canSendReminder && (
                        <TableHead scope="col" numeric>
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
                          <TableCell className="font-medium">
                            {participant.userName}
                          </TableCell>
                          <TableCell>
                            <RaterTypeList items={split.completed} />
                          </TableCell>
                          <TableCell>
                            <RaterTypeList items={split.notCompleted} />
                          </TableCell>
                          <TableCell numeric>
                            {participant.completed}/{participant.total}
                          </TableCell>
                          <TableCell className="tabular-nums text-sm text-muted-foreground">
                            {formatReminderDateTime(participant.lastRemindedAt)}
                          </TableCell>
                          {canSendReminder && (
                            <TableCell numeric>
                              {hasUnsubmittedTasks(participant) ? (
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
