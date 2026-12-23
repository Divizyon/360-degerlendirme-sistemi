// Sonuçlar özetinin (086) verisi: dönemler (iterasyon), dönem başına genel puan ve katılım. Saf kural; veriler
// load-team-results.ts'de okunur.
//
// Sonuçlar sayfasının özeti ve ekip detayı ekip kartlarıyla kurulur (teamRows: team-overview-rows.ts, model
// team-summary.ts). Buradaki `rows` ve `competencyRows` eski sprint çizgisi modelidir (bir sprint adı bir çizgi: her
// dönemde aynı adlı sprintin puanı); hiçbir ekran kullanmıyor. Kaldırılması load-team-results.ts'ye ve testlerine
// dokunmayı gerektirdiği için ayrı adımda yapılacak.
import { averageCompetencyScores } from "./competency-changes";
import type { OverviewTeamRow } from "./team-overview-rows";
import { sprintScore, type PeriodTotal } from "./team-results-extras";

/** Mini grafikte gösterilen en fazla dönem sayısı (gösterilen dönem dahil). */
export const MAX_SPARK_PERIODS = 4;

export type OverviewRow = {
  /** Çizgi kimliği: gösterilen dönemdeki aynı adlı sprintin kimliği. */
  sprintId: number;
  sprintName: string;
  iterationId: number;
  /** Sprintin genel puanı (sprintScore); puan yoksa null. */
  average: number | null;
  /** Puanı hesaplanan katılımcı sayısı (period_results.scored_count toplamı); ortalamanın ağırlığı. */
  people: number;
  /** Gösterilen dönemde sprintin farklı kişi sayısı (sütunda "N kişi"); kişi verisi yoksa ya da önceki dönemse null. */
  distinctPeople: number | null;
  /** Tamamlanan form. */
  submitted: number;
  /** Atanan form. */
  expected: number;
};

/**
 * Dönem × sprint çizgisi × yetkinlik puanı: dönemdeki katılımcıların birleşik yetkinlik puanlarının ortalaması
 * (averageCompetencyScores). Yetkinlik değişimi tablosu bunlardan kurulur (competency-changes.ts).
 */
export type OverviewCompetencyRow = {
  competencyId: string;
  name: string;
  /** Çizgi kimliği (OverviewRow.sprintId ile aynı). */
  sprintId: number;
  iterationId: number;
  /** Puan yoksa null. */
  average: number | null;
};

export type OverviewPeriod = {
  iterationId: number;
  /** Seçicide gösterilen ad: "Aralık 2026" (sondaki "dönemi" atılır). */
  name: string;
  /** Cümledeki ad: ay adıyla başlıyorsa ay ("Kasım"), değilse `name`. */
  label: string;
  /** Grafik ekseni: ay adıyla başlıyorsa üç harf ("Kas"), değilse `name`. */
  shortLabel: string;
};

/**
 * Bir dönemin genel puanı: dönemin BÜTÜN yayımlanmış sprintlerinden (sprintScore), yalnız gösterilen dönemle aynı
 * adlı sprintlerden değil. Özetteki ortalama ve "Kasım'da 4,08" bundan hesaplanır.
 */
export type OverviewPeriodScore = Pick<OverviewRow, "iterationId" | "average" | "people">;

export type ResultsOverviewData = {
  iterationId: number;
  iterationName: string;
  /** Eskiden yeniye, gösterilen döneme kadar (o dahil) sonucu olan dönemler; sonuncusu gösterilen dönemdir. */
  periods: OverviewPeriod[];
  rows: OverviewRow[];
  /** Dönem başına genel puan (`periods` sırasıyla). Yoksa dönemin satırlarından hesaplanır. */
  periodScores?: OverviewPeriodScore[];
  /** Gösterilen dönemdeki farklı kişi sayısı; kişi verisi okunamadıysa null. */
  peopleCount: number | null;
  /** Yetkinlik puanları (dönem × çizgi × yetkinlik); okunmadıysa yok, tablo gösterilmez. */
  competencyRows?: OverviewCompetencyRow[];
  /**
   * Gösterilen dönemin sprint + ekip kartları (team-overview-rows.ts): sprint başlangıcı, sonra ekip adı sırasıyla.
   * Sonuçlar özeti bunlardan kurulur; yoksa özette kart çizilmez.
   */
  teamRows?: OverviewTeamRow[];
};

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

const lower = (text: string) => text.toLocaleLowerCase("tr");

/** Seçicideki dönem adı: "Aralık 2026 dönemi" → "Aralık 2026", "Güz 2026 Dönemi" → "Güz 2026". */
export function periodDisplayName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const suffix = " dönemi";
  return lower(trimmed).endsWith(suffix) && trimmed.length > suffix.length
    ? trimmed.slice(0, -suffix.length)
    : trimmed;
}

function monthOf(name: string): string | undefined {
  const first = lower(name.trim().split(/\s+/)[0] ?? "");
  return MONTHS.find((month) => lower(month) === first);
}

/** Cümledeki dönem adı: "Kasım 2026 dönemi" → "Kasım"; ay adı yoksa seçicideki ad. */
export function periodLabel(name: string): string {
  return monthOf(name) ?? periodDisplayName(name);
}

/** Grafik eksenindeki kısa ad: "Kasım 2026" → "Kas", "Ağustos" → "Ağu"; ay adı yoksa seçicideki ad. */
export function periodShortLabel(name: string): string {
  const month = monthOf(name);
  return month ? month.slice(0, 3) : periodDisplayName(name);
}

function overviewPeriod(iterationId: number, rawName: string): OverviewPeriod {
  return {
    iterationId,
    name: periodDisplayName(rawName),
    label: periodLabel(rawName),
    shortLabel: periodShortLabel(rawName),
  };
}

const nameKey = (name: string) => lower(name.trim());

/**
 * Başlangıç tarihine göre sıralama, eşitse kimlik. İki taraftan birinin başlangıcı yoksa kimliğe göre: boş tarih
 * ("") bütün tarihlerden önce gelip sprinti ya da dönemi en başa atmasın.
 */
export function compareByStart(a: { id: number; startsOn: string }, b: { id: number; startsOn: string }): number {
  if (a.startsOn === "" || b.startsOn === "") return a.id - b.id;
  return a.startsOn.localeCompare(b.startsOn) || a.id - b.id;
}

export function buildOverviewData(input: {
  iterationId: number;
  iterationNames: ReadonlyMap<number, string>;
  /** Sonucu yayımlanmış sprintler (bütün dönemler). */
  sprints: readonly { id: number; name: string; iterationId: number | null; startsOn: string }[];
  /** Yayımlanmış sprint dönemleri (ekip seçiliyse yalnız o ekibin). */
  periods: readonly { id: string; sprintId: number }[];
  totals: readonly PeriodTotal[];
  /** Dönem başına atanan / tamamlanan form (deg360.get_team_participation). */
  forms?: readonly { periodId: string; assignedCount: number; completedCount: number }[];
  /** Gösterilen dönemin (dönem, kişi) satırları; farklı kişi sayısı için. */
  participants?: readonly { periodId: string; participantId: string }[];
  /** Katılımcıların birleşik yetkinlik puanları (participant_results, rater_type ve rater_id boş). */
  competencyScores?: readonly { periodId: string; competencyId: string; score: number | null }[];
  /** Yetkinlik adları; adı bulunamayan yetkinlik "Adı bulunamayan yetkinlik" olur. */
  competencies?: readonly { id: string; name: string }[];
}): ResultsOverviewData | null {
  const periodsBySprint = new Map<number, string[]>();
  for (const period of input.periods) {
    periodsBySprint.set(period.sprintId, [...(periodsBySprint.get(period.sprintId) ?? []), period.id]);
  }
  const sprints = input.sprints.flatMap((sprint) =>
    sprint.iterationId !== null && periodsBySprint.has(sprint.id) ? [{ ...sprint, iterationId: sprint.iterationId }] : [],
  );

  // Dönem sırası: dönemin tarihi olan en erken sprint başlangıcı (compareByStart; tarihli sprinti yoksa kimlik).
  const iterationStart = new Map<number, string>();
  for (const sprint of sprints) {
    const start = iterationStart.get(sprint.iterationId);
    if (start === undefined || (sprint.startsOn !== "" && (start === "" || sprint.startsOn < start))) {
      iterationStart.set(sprint.iterationId, sprint.startsOn);
    }
  }
  if (!iterationStart.has(input.iterationId)) return null;
  const rawName = (id: number) => input.iterationNames.get(id) ?? `Dönem ${id}`;
  const allIterationIds = [...iterationStart.keys()].toSorted((a, b) =>
    compareByStart({ id: a, startsOn: iterationStart.get(a) ?? "" }, { id: b, startsOn: iterationStart.get(b) ?? "" }),
  );
  const currentIndex = allIterationIds.indexOf(input.iterationId);
  const periods = allIterationIds.slice(0, currentIndex + 1).map((id) => overviewPeriod(id, rawName(id)));

  // Çizgiler: gösterilen dönemin sprintleri, başlangıca göre; aynı adlı ikinci sprint aynı çizgiye girer.
  const lines: { sprintId: number; name: string }[] = [];
  for (const sprint of sprints.filter((item) => item.iterationId === input.iterationId).toSorted(compareByStart)) {
    if (!lines.some((line) => nameKey(line.name) === nameKey(sprint.name))) lines.push({ sprintId: sprint.id, name: sprint.name });
  }

  const sum = (ids: readonly string[], pick: (row: { assignedCount: number; completedCount: number }) => number) => {
    const set = new Set(ids);
    return (input.forms ?? []).reduce(
      (total, row) => (set.has(row.periodId) && row.assignedCount > 0 ? total + pick(row) : total),
      0,
    );
  };
  const distinctPeople = (ids: readonly string[]) => {
    const set = new Set(ids);
    return new Set((input.participants ?? []).filter((row) => set.has(row.periodId)).map((row) => row.participantId)).size;
  };

  /** Bir dönemde çizginin (aynı adlı sprintlerin) yayımlanmış dönem kimlikleri. */
  const linePeriodIds = (iterationId: number, name: string) =>
    sprints
      .filter((sprint) => sprint.iterationId === iterationId && nameKey(sprint.name) === nameKey(name))
      .flatMap((sprint) => periodsBySprint.get(sprint.id) ?? []);

  const rows: OverviewRow[] = periods.flatMap((period) =>
    lines.flatMap((line) => {
      const periodIds = linePeriodIds(period.iterationId, line.name);
      if (periodIds.length === 0) return [];
      const score = sprintScore(periodIds, input.totals);
      const isCurrent = period.iterationId === input.iterationId;
      return [
        {
          sprintId: line.sprintId,
          sprintName: line.name,
          iterationId: period.iterationId,
          average: score.average,
          people: score.count,
          distinctPeople: isCurrent && input.participants ? distinctPeople(periodIds) : null,
          submitted: sum(periodIds, (row) => Math.min(row.completedCount, row.assignedCount)),
          expected: sum(periodIds, (row) => row.assignedCount),
        },
      ];
    }),
  );

  /** Bir dönemin bütün yayımlanmış sprint dönemleri (çizgiyle eşleşsin eşleşmesin). */
  const iterationPeriodIds = (iterationId: number) =>
    sprints.filter((sprint) => sprint.iterationId === iterationId).flatMap((sprint) => periodsBySprint.get(sprint.id) ?? []);
  const currentPeriodIds = iterationPeriodIds(input.iterationId);
  const periodScores = periods.map((period): OverviewPeriodScore => {
    const score = sprintScore(iterationPeriodIds(period.iterationId), input.totals);
    return { iterationId: period.iterationId, average: score.average, people: score.count };
  });

  // Yetkinlik puanları: OverviewRow'larla aynı dönem × çizgi gruplarından; yetkinlikler ada göre.
  let competencyRows: OverviewCompetencyRow[] | undefined;
  if (input.competencyScores !== undefined) {
    const scores = input.competencyScores;
    const nameById = new Map((input.competencies ?? []).map((item) => [item.id, item.name]));
    const nameOf = (id: string) => nameById.get(id) ?? "Adı bulunamayan yetkinlik";
    competencyRows = periods
      .flatMap((period) =>
        lines.flatMap((line) => {
          const periodIds = linePeriodIds(period.iterationId, line.name);
          if (periodIds.length === 0) return [];
          return [...averageCompetencyScores(periodIds, scores)].map(
            ([competencyId, average]): OverviewCompetencyRow => ({
              competencyId,
              name: nameOf(competencyId),
              sprintId: line.sprintId,
              iterationId: period.iterationId,
              average,
            }),
          );
        }),
      )
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));
  }

  return {
    iterationId: input.iterationId,
    iterationName: rawName(input.iterationId),
    periods,
    rows,
    periodScores,
    peopleCount: input.participants ? distinctPeople(currentPeriodIds) : null,
    ...(competencyRows === undefined ? {} : { competencyRows }),
  };
}
