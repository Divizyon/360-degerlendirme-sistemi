"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { selectClassName } from "@/features/period/form-styles";
import { PageHeader } from "@/features/ui-kit/page-header";
import { ProgressRing } from "@/features/ui-kit/progress-ring";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import { sortTeamCompletionRates, teamFilterKey, type OverallCompletionData } from "./completion";
import { teamRateBadgeVariant } from "./overall-completion-view";
import { teamDetailPath } from "./team-detail";

const DESCRIPTION = "Seçili dönemde her ekibin değerlendirme görevlerini ne kadar tamamladığı.";

/** Program team overview (Efe rev33): one card per team with its overall completion. */
export function TeamOverviewView({ data }: { data: OverallCompletionData }) {
  const router = useRouter();
  const { periods, selectedPeriod, completion, teamCompletions, participantsByTeam } = data;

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
    participantsByTeam.map((group) => [teamFilterKey(group.teamId), group.participants.length]),
  );
  const teams = sortTeamCompletionRates(teamCompletions, "desc");

  return (
    <section className="space-y-6" aria-labelledby="team-overview-heading">
      <PageHeader
        title="Genel bakış"
        titleId="team-overview-heading"
        description={DESCRIPTION}
        actions={
          <div className="space-y-1.5">
            <label htmlFor="overview-period-select" className="block text-sm font-medium">
              Dönem
            </label>
            <select
              id="overview-period-select"
              value={selectedPeriod.id}
              onChange={(event) =>
                router.push(`/genel-bakis?donem=${encodeURIComponent(event.target.value)}`)
              }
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

      <p className="text-sm text-muted-foreground">
        Program geneli:{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {completion.percent === null ? "—" : `%${completion.percent}`}
        </span>{" "}
        ({completion.completed}/{completion.assigned} görev)
      </p>

      {teams.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label="Ekiplerin tamamlama oranı">
          {teams.map((team) => {
            const { percent, completed, assigned, remaining } = team.completion;
            const participants = participantCounts.get(teamFilterKey(team.teamId)) ?? 0;
            return (
              <li key={teamFilterKey(team.teamId)}>
                {/* Efe rev35: the whole card opens the team detail page, keeping the period. */}
                <Link
                  href={teamDetailPath(teamFilterKey(team.teamId), selectedPeriod.id)}
                  aria-label={`${team.teamName} ekip detayı, %${percent ?? "—"} tamamlandı`}
                  className="group block h-full rounded-[var(--radius-card)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                >
                  <Card className="h-full transition-[border-color,box-shadow] group-hover:border-[var(--accent-default)] group-hover:shadow-[var(--shadow-pop)]">
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle as="h2" className="truncate">
                          {team.teamName}
                        </CardTitle>
                        <CardDescription>{participants} kişi</CardDescription>
                      </div>
                      {percent !== null && (
                        <Badge variant={teamRateBadgeVariant(percent)}>
                          {percent >= 100 ? "Tamamlandı" : percent >= 60 ? "Devam ediyor" : "Geride"}
                        </Badge>
                      )}
                    </CardHeader>
                    <CardContent className="flex items-center gap-5">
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
                      <dl className="grid gap-1 text-sm tabular-nums">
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
    </section>
  );
}
