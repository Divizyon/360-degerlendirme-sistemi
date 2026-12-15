// Mentorun ekip sonuçları ekranı (US 6.1.1).
// Server Component: dönem seçimi düz bir GET formundaki çiplerle yapılır (?donem=<id>).
// Tasarım: docs/design/design-rules.md (çip = dönem seçici, tablo satır çizgili, sayılar sağa hizalı).
import { Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore } from "@/features/results/calculate-results";

import { MENTOR_TEAM_RESULTS_MESSAGES, type MentorTeamResultsPageData } from "./load-mentor-team-results";
import { MENTOR_TEAM_RATER_TYPES, type MentorTeamRaterType } from "./mentor-team-scores";

export const PERIOD_PARAM = "donem";

const EMPTY_CELL = "—";
const SCALE = "(1–5)";

const TYPE_LABELS: Record<MentorTeamRaterType, string> = {
  self: "Öz",
  teammate: "Akran",
  mentor: "Mentor",
};

function ScoreCell({ score }: { score: number | null }) {
  if (score === null) return <span className="text-[var(--text-secondary)]">{EMPTY_CELL}</span>;
  return <span className="tabular-nums">{formatScore(score)}</span>;
}

export function MentorTeamResultsView({ data }: { data: MentorTeamResultsPageData }) {
  if (data.selectedPeriod === null || data.view === null) {
    return (
      <EmptyState
        icon={<Users />}
        role="status"
        title="Gösterilecek ekip sonucu yok"
        description={MENTOR_TEAM_RESULTS_MESSAGES.noPublishedPeriods}
      />
    );
  }

  const selectedId = data.selectedPeriod.id;
  const { view } = data;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="mentor-team-results-period">
        <h2 id="mentor-team-results-period" className="text-sm font-semibold">
          Değerlendirme dönemi
        </h2>
        <form method="get" className="flex flex-wrap gap-2">
          {data.periods.map((period) => (
            <Chip
              key={period.id}
              type="submit"
              name={PERIOD_PARAM}
              value={period.id}
              selected={period.id === selectedId}
            >
              {period.label}
            </Chip>
          ))}
        </form>
        <p className="max-w-[65ch] text-sm text-[var(--text-secondary)]">
          {MENTOR_TEAM_RESULTS_MESSAGES.peerThresholdNote}
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>{data.selectedPeriod.label}</h3>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-1">
            <p className="text-sm text-[var(--text-secondary)]">Genel puan {SCALE}</p>
            {view.overall.score === null ? (
              <p className="text-[var(--text-secondary)]">{EMPTY_CELL}</p>
            ) : (
              <p className="font-heading text-[2.4em] leading-none font-semibold tabular-nums">
                {formatScore(view.overall.score)}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <section
        className="grid grid-cols-1 gap-5 sm:grid-cols-3"
        aria-label="Değerlendirme türü ortalamaları"
      >
        {MENTOR_TEAM_RATER_TYPES.map((type) => {
          const cell = view.byType[type];
          return (
            <Card key={type}>
              <CardHeader>
                <CardTitle>
                  <h3>
                    {TYPE_LABELS[type]} {SCALE}
                  </h3>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {cell.score === null ? (
                  <p className="text-[var(--text-secondary)]">{EMPTY_CELL}</p>
                ) : (
                  <p className="font-heading text-[2.4em] leading-none font-semibold tabular-nums">
                    {formatScore(cell.score)}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>Yetkinlik puanları</h3>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {view.competencies.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Bu dönem için yetkinlik sonucu yok.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-[var(--bg-muted)]">Yetkinlik</TableHead>
                  <TableHead numeric>Puan {SCALE}</TableHead>
                  {MENTOR_TEAM_RATER_TYPES.map((type) => (
                    <TableHead key={type} numeric>
                      {TYPE_LABELS[type]} {SCALE}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.competencies.map((competency) => (
                  <TableRow key={competency.id}>
                    <TableCell className="sticky left-0 bg-[var(--bg-surface)] font-semibold">
                      {competency.name}
                    </TableCell>
                    <TableCell numeric>
                      <ScoreCell score={competency.score.score} />
                    </TableCell>
                    <TableCell numeric>
                      <ScoreCell score={competency.self.score} />
                    </TableCell>
                    <TableCell numeric>
                      <ScoreCell score={competency.teammate.score} />
                    </TableCell>
                    <TableCell numeric>
                      <ScoreCell score={competency.mentor.score} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
