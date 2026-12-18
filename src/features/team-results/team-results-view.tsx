// Program ekibinin ve direktörün ekip sonuçları ekranı (US 6.3.1, T6.3.1-01; görünüm: CU-z8r3fedk9n prototip
// "Ekip sonuçları"). Server Component: sprint, düz bir GET formundaki çiplerle seçilir (?sprint=<id>);
// tarayıcıda hesaplama ve JavaScript gerekmez. Veri aynıdır; yalnız düzen ve çizim prototipe uyarlandı.
import { Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatScore, RELATIONS } from "@/features/results/calculate-results";
import {
  BigScore,
  GapBar,
  HeatScore,
  RankedListCard,
  ScoreBar,
  ScoreGauge,
  VisualCard,
} from "@/features/results/result-visuals";
import {
  rankStrengths,
  scorePercent,
  selfVsOthersGap,
} from "@/features/results/result-visuals-math";
import { RATER_TYPE_LABELS } from "@/lib/rater-types";

import {
  TEAM_RESULTS_MESSAGES,
  type TeamResultsPageData,
} from "./load-team-results";
import type { ProgramOverview } from "./program-overview";
import type { TeamScore } from "./team-scores";

export const SPRINT_PARAM = "sprint";

const NOT_CALCULATED = "Hesaplanamadı";
const SCALE = "(1–5)";

function ScoreText({ score }: { score: number | null }) {
  // AC5: hesaplanamayan puanda sıfır değil "Hesaplanamadı" yazar.
  if (score === null)
    return (
      <span className="text-[var(--text-secondary)]">{NOT_CALCULATED}</span>
    );
  return <b className="tabular-nums">{formatScore(score)}</b>;
}

function ProgramOverviewCard({ overview }: { overview: ProgramOverview }) {
  return (
    <VisualCard
      title="Program Geneli"
      description={
        <>
          {/* Sayıya göre ek değiştiği için ("3'ünün", "5'inin") ekli kalıp yerine "N ekibin" yazılır. */}
          {overview.teamCount} ekipten {overview.publishedTeamCount} ekibin
          sonuçları yayımlandı. Ortalama, yayımlanmış ekiplerdeki geçerli
          katılımcı puanlarından hesaplanır.
        </>
      }
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <ScoreGauge
          score={overview.overall.average}
          label={`Program genel puanı ${SCALE}`}
        />
        <p className="text-sm text-[var(--text-secondary)]">
          Genel puan {SCALE}
        </p>
        {/* Program Geneli'nde geçerli sonuç yoksa "—" yazar (PO kararı, 13 Aralık). */}
        <BigScore score={overview.overall.average} />
      </div>
    </VisualCard>
  );
}

function TeamComparisonCard({
  teams,
  programAverage,
}: {
  teams: TeamScore[];
  programAverage: number | null;
}) {
  return (
    <VisualCard
      title="Ekip karşılaştırması"
      description={
        programAverage === null
          ? "Genel puan"
          : "Genel puan · kesikli çizgi program ortalaması"
      }
      className="lg:col-span-2"
    >
      <div className="relative flex flex-col gap-4">
        {teams.map((team) => (
          <div key={team.periodId} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold">{team.teamName}</span>
              <ScoreText score={team.overall} />
            </div>
            <ScoreBar score={team.overall} />
          </div>
        ))}
        {programAverage !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 border-l-2 border-dashed border-[var(--border-strong)]"
            style={{ left: `${scorePercent(programAverage)}%` }}
          />
        )}
      </div>
    </VisualCard>
  );
}

function ProgramCompetencies({ overview }: { overview: ProgramOverview }) {
  const { strengths, growth } = rankStrengths(
    overview.competencies.map((c) => ({
      id: c.competencyId,
      name: c.name,
      score: c.average,
    })),
  );
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <VisualCard
        title="Yetkinlik bazında program ortalaması"
        description="1–5 ölçeği"
        className="lg:col-span-2"
      >
        {overview.competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Bu dönem için program geneli yetkinlik sonucu yok.
          </p>
        ) : (
          <ul className="flex flex-col gap-3.5">
            {overview.competencies.map((competency) => (
              <li
                key={competency.competencyId}
                className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3"
              >
                <span className="truncate text-sm font-semibold">
                  {competency.name}
                </span>
                <ScoreBar score={competency.average} tone="heat" />
                <b className="text-right tabular-nums">
                  {competency.average === null
                    ? "—"
                    : formatScore(competency.average)}
                </b>
              </li>
            ))}
          </ul>
        )}
      </VisualCard>
      <div className="flex flex-col gap-5">
        <RankedListCard
          title="Güçlü yönler"
          items={strengths}
          tone="strength"
        />
        <RankedListCard title="Gelişim alanları" items={growth} tone="growth" />
      </div>
    </div>
  );
}

function TeamCard({ team }: { team: TeamScore }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle>{team.teamName}</CardTitle>
          <p className="text-sm text-[var(--text-secondary)]">
            Genel puan {SCALE}: <ScoreText score={team.overall} />
          </p>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {team.competencies.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Bu ekip için yetkinlik sonucu yok.
          </p>
        ) : (
          <>
            {/* Mobilde tablo yatay kaydırılır (Table kendi kapsayıcısında), ilk sütun sabit kalır. */}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-[var(--bg-muted)]">
                    Yetkinlik
                  </TableHead>
                  {RELATIONS.map((relation) => (
                    <TableHead key={relation} numeric>
                      {RATER_TYPE_LABELS[relation]} {SCALE}
                    </TableHead>
                  ))}
                  <TableHead className="min-w-36">Öz – diğerleri</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {team.competencies.map((competency) => {
                  const self =
                    competency.relations.find(
                      (cell) => cell.relation === "self",
                    )?.score ?? null;
                  const others = competency.relations
                    .filter((cell) => cell.relation !== "self")
                    .map((c) => c.score);
                  return (
                    <TableRow key={competency.competencyId}>
                      <TableCell className="sticky left-0 bg-[var(--bg-surface)] font-semibold">
                        {competency.name}
                      </TableCell>
                      {competency.relations.map((cell) => (
                        <TableCell key={cell.relation} numeric>
                          <HeatScore
                            score={cell.score}
                            empty={NOT_CALCULATED}
                          />
                        </TableCell>
                      ))}
                      <TableCell>
                        <GapBar gap={selfVsOthersGap(self, others)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <i
                  aria-hidden="true"
                  className="size-2.5 rounded-sm bg-[var(--accent-default)]"
                />
                Kendini daha yüksek görüyor
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i
                  aria-hidden="true"
                  className="size-2.5 rounded-sm bg-[var(--status-info-fg)]"
                />
                Kendini daha düşük görüyor
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function TeamResultsView({ data }: { data: TeamResultsPageData }) {
  if (data.selectedSprint === null) {
    // Boş durum: kesikli kenar, başlık ve tek cümle açıklama (design-rules §5).
    return (
      <EmptyState
        icon={<Users />}
        role="status"
        title="Gösterilecek ekip sonucu yok"
        description={TEAM_RESULTS_MESSAGES.noPublished}
      />
    );
  }

  const selectedId = data.selectedSprint.id;
  const overview = data.programOverview;

  return (
    <div className="flex flex-col gap-5">
      <section
        className="flex flex-col gap-3"
        aria-labelledby="team-results-sprint"
      >
        <h2 id="team-results-sprint" className="text-h3">
          Değerlendirme dönemi
        </h2>
        {/* Her çip formu kendi sprintiyle gönderir; seçili olan aria-pressed ile duyurulur. */}
        <form method="get" className="flex flex-wrap gap-2">
          {data.sprints.map((sprint) => (
            <Chip
              key={sprint.id}
              type="submit"
              name={SPRINT_PARAM}
              value={sprint.id}
              selected={sprint.id === selectedId}
            >
              {sprint.name}
            </Chip>
          ))}
        </form>
        <p className="max-w-[65ch] text-sm text-[var(--text-secondary)]">
          Sonucu yayımlanmış ekipler gösterilir. Puanlar yalnızca geçerli puanı
          olan katılımcılardan hesaplanır; eksik ya da eşik nedeniyle gizlenen
          puanlar sıfır sayılmaz.
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        {overview && <ProgramOverviewCard overview={overview} />}
        <TeamComparisonCard
          teams={data.teams}
          programAverage={overview?.overall.average ?? null}
        />
      </div>

      {overview && <ProgramCompetencies overview={overview} />}

      <section
        className="flex flex-col gap-5"
        aria-label={`${data.selectedSprint.name} ekip sonuçları`}
      >
        <h2 className="text-h2">Ekip detayı</h2>
        {data.teams.map((team) => (
          <TeamCard key={team.periodId} team={team} />
        ))}
      </section>
    </div>
  );
}
