// Program ekibinin ekip sonuçları ekranı (US 6.3.1, T6.3.1-01). Server Component: sprint düz bir GET
// formuyla seçilir (?sprint=<id>); tarayıcıda hesaplama yapılmaz.
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { selectClassName } from "@/features/question-bank/select-class";
import { formatScore, RELATIONS } from "@/features/results/calculate-results";
import { RELATION_LABELS } from "@/features/results/load-results";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";
import type { TeamScore } from "./team-scores";

export const SPRINT_PARAM = "sprint";

const NOT_CALCULATED = "Hesaplanamadı";

function ScoreText({ score }: { score: number | null }) {
  // AC5: hesaplanamayan puanda sıfır değil "Hesaplanamadı" yazar.
  if (score === null) return <span className="text-muted-foreground">{NOT_CALCULATED}</span>;
  return <span className="tabular-nums">{formatScore(score)}</span>;
}

function TeamCard({ team }: { team: TeamScore }) {
  const headingId = `team-${team.periodId}`;
  return (
    <Card aria-labelledby={headingId}>
      <CardHeader>
        <CardTitle id={headingId}>{team.teamName}</CardTitle>
        <CardDescription>
          Genel puan: <ScoreText score={team.overall} />
        </CardDescription>
      </CardHeader>
      <CardContent>
        {team.competencies.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bu ekip için yetkinlik sonucu yok.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Yetkinlik</TableHead>
                  {RELATIONS.map((relation) => (
                    <TableHead key={relation} className="text-right">
                      {RELATION_LABELS[relation]}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {team.competencies.map((competency) => (
                  <TableRow key={competency.competencyId}>
                    <TableCell className="font-medium">{competency.name}</TableCell>
                    {competency.relations.map((cell) => (
                      <TableCell key={cell.relation} className="text-right">
                        <ScoreText score={cell.score} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function TeamResultsView({ data }: { data: TeamResultsPageData }) {
  if (data.selectedSprint === null) {
    return (
      <Card>
        <CardContent>
          <p role="status" className="text-sm text-muted-foreground">
            {TEAM_RESULTS_MESSAGES.noPublished}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Değerlendirme dönemi</CardTitle>
          <CardDescription>
            Listede sonucu yayımlanmış ekip dönemi olan sprintler var. Puanlar yalnızca geçerli puanı olan
            katılımcılardan hesaplanır; eksik ya da eşik nedeniyle gizlenen puanlar sıfır sayılmaz.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field className="sm:flex-1">
              <FieldLabel htmlFor="team-results-sprint">Sprint</FieldLabel>
              <select
                id="team-results-sprint"
                name={SPRINT_PARAM}
                defaultValue={String(data.selectedSprint.id)}
                className={selectClassName}
              >
                {data.sprints.map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit">Sonuçları göster</Button>
          </form>
        </CardContent>
      </Card>

      <section className="flex flex-col gap-4" aria-label={`${data.selectedSprint.name} ekip sonuçları`}>
        {data.teams.map((team) => (
          <TeamCard key={team.periodId} team={team} />
        ))}
      </section>
    </div>
  );
}
