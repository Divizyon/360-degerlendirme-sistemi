// Program ekibinin ekip sonuçları ekranı (US 6.3.1, T6.3.1-01). Server Component: sprint, düz bir GET
// formundaki çiplerle seçilir (?sprint=<id>); tarayıcıda hesaplama ve JavaScript gerekmez.
// Tasarım: docs/design/design-rules.md (çip = dönem seçici, tablo satır çizgili, sayılar sağa hizalı).
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore, RELATIONS } from "@/features/results/calculate-results";
import { RATER_TYPE_LABELS } from "@/lib/rater-types";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";
import { MIN_PROGRAM_PARTICIPANT_COUNT, type ProgramAverageView, type ProgramOverview } from "./program-overview";
import type { TeamScore } from "./team-scores";

export const SPRINT_PARAM = "sprint";

const NOT_CALCULATED = "Hesaplanamadı";
const SCALE = "(1–5)";

function ScoreText({ score }: { score: number | null }) {
  // AC5: hesaplanamayan puanda sıfır değil "Hesaplanamadı" yazar.
  if (score === null) return <span className="text-[var(--text-secondary)]">{NOT_CALCULATED}</span>;
  return <span className="tabular-nums">{formatScore(score)}</span>;
}

function TeamCard({ team }: { team: TeamScore }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>{team.teamName}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-[var(--text-secondary)]">Genel puan {SCALE}</p>
          {team.overall === null ? (
            <p>
              <ScoreText score={null} />
            </p>
          ) : (
            // Büyük sayı (KPI): Manrope 600, ≈38px.
            <p className="font-heading text-[2.4em] leading-none font-semibold tabular-nums">
              {formatScore(team.overall)}
            </p>
          )}
        </div>

        {team.competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Bu ekip için yetkinlik sonucu yok.</p>
        ) : (
          // Mobilde tablo yatay kaydırılır (Table kendi kapsayıcısında), ilk sütun sabit kalır.
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-[var(--bg-muted)]">Yetkinlik</TableHead>
                {RELATIONS.map((relation) => (
                  <TableHead key={relation} numeric>
                    {RATER_TYPE_LABELS[relation]} {SCALE}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {team.competencies.map((competency) => (
                <TableRow key={competency.competencyId}>
                  <TableCell className="sticky left-0 bg-[var(--bg-surface)] font-semibold">
                    {competency.name}
                  </TableCell>
                  {competency.relations.map((cell) => (
                    <TableCell key={cell.relation} numeric>
                      <ScoreText score={cell.score} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/** Program düzeyi ortalama: gizliyse nedenini, hesaplanamıyorsa "Hesaplanamadı"yı yazar. */
function ProgramAverageText({ value }: { value: ProgramAverageView }) {
  if (value.hiddenByMinimum) {
    return (
      <span className="text-sm text-[var(--text-secondary)]">
        En az {MIN_PROGRAM_PARTICIPANT_COUNT} katılımcının sonucu gerekir
      </span>
    );
  }
  return <ScoreText score={value.average} />;
}

function ProgramOverviewCard({ overview }: { overview: ProgramOverview }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>Program Geneli</h3>
        </CardTitle>
        <CardDescription>
          {/* Sayıya göre ek değiştiği için ("3'ünün", "5'inin") ekli kalıp yerine "N ekibin" yazılır. */}
          {overview.teamCount} ekipten {overview.publishedTeamCount} ekibin sonuçları yayımlandı. Ortalama, yayımlanmış
          ekiplerdeki geçerli katılımcı puanlarından hesaplanır.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-[var(--text-secondary)]">Genel puan {SCALE}</p>
          {overview.overall.average === null ? (
            <p>
              <ProgramAverageText value={overview.overall} />
            </p>
          ) : (
            <p className="font-heading text-[2.4em] leading-none font-semibold tabular-nums">
              {formatScore(overview.overall.average)}
            </p>
          )}
        </div>

        {overview.competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Bu dönem için program geneli yetkinlik sonucu yok.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-[var(--bg-muted)]">Yetkinlik</TableHead>
                <TableHead numeric>Program ortalaması {SCALE}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.competencies.map((competency) => (
                <TableRow key={competency.competencyId}>
                  <TableCell className="sticky left-0 bg-[var(--bg-surface)] font-semibold">{competency.name}</TableCell>
                  <TableCell numeric>
                    <ProgramAverageText value={competency} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export function TeamResultsView({ data }: { data: TeamResultsPageData }) {
  if (data.selectedSprint === null) {
    // Boş durum: kesikli kenar, başlık ve tek cümle açıklama (design-rules §5).
    return (
      <EmptyState role="status" title="Gösterilecek ekip sonucu yok" description={TEAM_RESULTS_MESSAGES.noPublished} />
    );
  }

  const selectedId = data.selectedSprint.id;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="team-results-sprint">
        <h2 id="team-results-sprint" className="text-sm font-semibold">
          Değerlendirme dönemi
        </h2>
        {/* Her çip formu kendi sprintiyle gönderir; seçili olan aria-pressed ile duyurulur. */}
        <form method="get" className="flex flex-wrap gap-2">
          {data.sprints.map((sprint) => (
            <Chip key={sprint.id} type="submit" name={SPRINT_PARAM} value={sprint.id} selected={sprint.id === selectedId}>
              {sprint.name}
            </Chip>
          ))}
        </form>
        <p className="max-w-[65ch] text-sm text-[var(--text-secondary)]">
          Sonucu yayımlanmış ekipler gösterilir. Puanlar yalnızca geçerli puanı olan katılımcılardan hesaplanır;
          eksik ya da eşik nedeniyle gizlenen puanlar sıfır sayılmaz.
        </p>
      </section>

      {data.programOverview && <ProgramOverviewCard overview={data.programOverview} />}

      <section className="flex flex-col gap-5" aria-label={`${data.selectedSprint.name} ekip sonuçları`}>
        {data.teams.map((team) => (
          <TeamCard key={team.periodId} team={team} />
        ))}
      </section>
    </div>
  );
}
