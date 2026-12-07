"use client";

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
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import {
  isBelowFullCompletion,
  sortTeamCompletionRates,
  type IncompleteTeamGroup,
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
    incompleteByTeam,
  } = data;

  if (!selectedPeriod || !completion) {
    return (
      <section className="space-y-6" aria-labelledby="overall-completion-heading">
        <div>
          <h1 id="overall-completion-heading" className="text-2xl font-semibold">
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
          <h1 id="overall-completion-heading" className="text-2xl font-semibold">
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
            className="h-9 min-w-56 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
          <CardTitle>{selectedPeriod.title}</CardTitle>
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
                <p className="text-3xl font-semibold tabular-nums">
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
              <dd className="text-xl font-semibold tabular-nums">
                {completion.assigned}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tamamlanan</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {completion.completed}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Kalan</dt>
              <dd className="text-xl font-semibold tabular-nums">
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
        <IncompleteParticipantsSection
          periodId={selectedPeriod.id}
          // Geçici kapalı: deg360.send_reminder RPC'si bekleniyor.
          canSendReminder={false}
          isActivePeriod={selectedPeriod.status === "active"}
          groups={incompleteByTeam}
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
            className="text-lg font-semibold"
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

function IncompleteParticipantsSection({
  periodId,
  canSendReminder,
  isActivePeriod,
  groups,
}: {
  periodId: string;
  canSendReminder: boolean;
  isActivePeriod: boolean;
  groups: readonly IncompleteTeamGroup[];
}) {
  return (
    <section
      className="space-y-4"
      aria-labelledby="incomplete-participants-heading"
    >
      <div>
        <h2
          id="incomplete-participants-heading"
          className="text-lg font-semibold"
        >
          Tamamlamayan katılımcılar
        </h2>
        <p className="text-sm text-muted-foreground">
          En az bir gönderilmemiş değerlendirme görevi bulunan kişiler ekip bazında listelenir.
        </p>
        {isActivePeriod && !canSendReminder && (
          <p className="mt-1 text-xs text-muted-foreground">
            Manuel hatırlatma gönderimi deg360.send_reminder RPC&apos;si eklendikten sonra açılacaktır.
          </p>
        )}
      </div>

      {groups.length === 0 ? (
        <EmptyState
          title="Tüm değerlendirmeler tamamlandı"
          description="Bu dönemde gönderilmemiş değerlendirme görevi kalan katılımcı bulunmuyor."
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
                    {group.teamName} tamamlamayan katılımcılar
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Katılımcı</TableHead>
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
                    {group.participants.map((participant) => (
                      <TableRow key={participant.userId}>
                        <TableCell>{participant.userName}</TableCell>
                        <TableCell numeric>
                          {participant.completed}/{participant.total}
                        </TableCell>
                        <TableCell className="tabular-nums text-sm text-muted-foreground">
                          {formatReminderDateTime(participant.lastRemindedAt)}
                        </TableCell>
                        {canSendReminder && (
                          <TableCell numeric>
                            <SendReminderButton
                              periodId={periodId}
                              userId={participant.userId}
                              userName={participant.userName}
                            />
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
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
