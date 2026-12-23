// Sonuçlar özetinin örnek verisi (086): yayımlanmış sonuç yokken ekran boş kalmasın diye özet bu modelle, "Örnek veri"
// rozetiyle gösterilir. Gerçek kişi ya da puan yok; kimlikler negatiftir. Yalnız bağlantılar gerçektir: örnek sprint
// aynı adlı gerçek sprintin ayrıntısına, eşleşen yoksa sprint listesine gider (sampleResultsSummary).
// Model gerçek veriyle aynı saf fonksiyondan (buildResultsSummaryModel) geçer.
import type { OverviewCompetencyRow, OverviewRow, ResultsOverviewData } from "./overview-rows";
import { buildResultsSummaryModel, sprintDetailHref, type ResultsSummaryModel } from "./results-overview";

const PERIODS = [
  { iterationId: -1, name: "Eylül 2026", label: "Eylül", shortLabel: "Eyl" },
  { iterationId: -2, name: "Ekim 2026", label: "Ekim", shortLabel: "Eki" },
  { iterationId: -3, name: "Kasım 2026", label: "Kasım", shortLabel: "Kas" },
  { iterationId: -4, name: "Aralık 2026", label: "Aralık", shortLabel: "Ara" },
];
const CURRENT = PERIODS[PERIODS.length - 1];

/**
 * Sprint çizgileri, sprint başlangıcı sırasında (kartlar ve yetkinlik tablosu bu sırayla dizilir): son 4 dönemin
 * puanı (eskiden yeniye), kişi sayısı ve gösterilen dönemin formları (toplam 98 / 112).
 */
const LINES = [
  { sprintId: -12, name: "360 Değerlendirme", people: 6, scores: [4.1, 4.15, 4.2, 4.31], submitted: 24, expected: 26 },
  { sprintId: -11, name: "Marketplace", people: 8, scores: [3.95, 3.99, 4.05, 4.19], submitted: 46, expected: 52 },
  { sprintId: -13, name: "Program İzleme", people: 5, scores: [3.97, 4.0, 4.03, 4.08], submitted: 17, expected: 20 },
  { sprintId: -14, name: "Günlük", people: 4, scores: [4.07, 4.06, 4.04, 3.94], submitted: 11, expected: 14 },
];

const rows: OverviewRow[] = LINES.flatMap((line) =>
  PERIODS.map((period, index): OverviewRow => {
    const isCurrent = period.iterationId === CURRENT.iterationId;
    return {
      sprintId: line.sprintId,
      sprintName: line.name,
      iterationId: period.iterationId,
      average: line.scores[index],
      people: line.people,
      distinctPeople: isCurrent ? line.people : null,
      submitted: isCurrent ? line.submitted : line.expected,
      expected: line.expected,
    };
  }),
);

const PREVIOUS = PERIODS[PERIODS.length - 2];

/**
 * Yetkinlik değişimi tablosu: Kasım puanı ve Aralık'taki değişim, sprint başına (LINES sırasıyla: 360 Değerlendirme,
 * Marketplace, Program İzleme, Günlük). Aralık puanı = Kasım puanı + değişim.
 */
const COMPETENCIES = [
  { id: "sample-problem-solving", name: "Problem çözme", previous: 4.1, changes: [0.22, 0.25, 0.1, 0.05] },
  { id: "sample-communication", name: "İletişim", previous: 4.05, changes: [0.2, 0.22, 0.05, -0.1] },
  { id: "sample-teamwork", name: "Takım çalışması", previous: 4.2, changes: [0.15, 0.18, 0.08, -0.05] },
  { id: "sample-ownership", name: "Sorumluluk alma", previous: 4.0, changes: [0.1, 0.09, 0.12, -0.15] },
  { id: "sample-technical", name: "Teknik yetkinlik", previous: 3.9, changes: [0.05, 0.08, -0.02, -0.04] },
  { id: "sample-feedback", name: "Geri bildirime açıklık", previous: 3.95, changes: [-0.05, 0.02, -0.04, -0.31] },
];
/** Sprintlerin Kasım puanlarındaki küçük farklar (örnek tablo düz görünmesin), LINES sırasıyla. */
const LINE_OFFSETS = [0.1, 0, -0.05, 0.05];

const round2 = (value: number) => Math.round(value * 100) / 100;

const competencyRows: OverviewCompetencyRow[] = COMPETENCIES.flatMap((competency) =>
  LINES.flatMap((line, index) => {
    const previous = round2(competency.previous + LINE_OFFSETS[index]);
    const base = { competencyId: competency.id, name: competency.name, sprintId: line.sprintId };
    return [
      { ...base, iterationId: PREVIOUS.iterationId, average: previous },
      { ...base, iterationId: CURRENT.iterationId, average: round2(previous + competency.changes[index]) },
    ];
  }),
);

const SAMPLE_OVERVIEW_DATA: ResultsOverviewData = {
  iterationId: CURRENT.iterationId,
  iterationName: CURRENT.name,
  periods: PERIODS,
  rows,
  peopleCount: LINES.reduce((sum, line) => sum + line.people, 0),
  competencyRows,
};

const model = buildResultsSummaryModel(SAMPLE_OVERVIEW_DATA);

/** Örnek özetin bağlantısız tabanı (href null); sayfa sampleResultsSummary ile gerçek bağlantıları ekler. */
export const SAMPLE_RESULTS_SUMMARY: ResultsSummaryModel = {
  ...model,
  columns: model.columns.map((column) => ({ ...column, href: null })),
  cards: model.cards.map((card) => ({ ...card, href: null })),
};

/** Bağlantı için aday gerçek sprint (getResultScope().sprints: kullanıcının kapsamı, yeniden eskiye). */
export type SampleLinkSprint = { id: number; name: string; iterationId: number | null };

const sprintNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");

/**
 * Örnek sprintle aynı adlı gerçek sprint (baştaki/sondaki boşluk ve büyük/küçük harf yok sayılır). Adaylar yeniden
 * eskiye verildiği için ilk eşleşen, başlangıcı en son olandır. Eşleşen yoksa undefined.
 */
export function matchSampleSprint(
  name: string,
  sprints: readonly SampleLinkSprint[],
): SampleLinkSprint | undefined {
  const key = sprintNameKey(name);
  return sprints.find((sprint) => sprintNameKey(sprint.name) === key);
}

/**
 * Örnek sprintin bağlantısı: eşleşen gerçek sprintin ayrıntısı; eşleşen yoksa sprint listesi (ikisi de
 * sprintDetailHref, gerçek veriyle aynı yardımcı).
 */
export function sampleSprintHref(name: string, sprints: readonly SampleLinkSprint[], canOpenSprintPage = false): string {
  const match = matchSampleSprint(name, sprints);
  return sprintDetailHref(match?.id ?? null, match?.iterationId ?? null, canOpenSprintPage);
}

/** Örnek özet, sütun ve kart bağlantıları gerçek sprintlere bağlanmış. Puan ve kişi değerleri örnek kalır. */
export function sampleResultsSummary(
  sprints: readonly SampleLinkSprint[],
  options: { canOpenSprintPage?: boolean } = {},
): ResultsSummaryModel {
  const canOpen = options.canOpenSprintPage ?? false;
  return {
    ...SAMPLE_RESULTS_SUMMARY,
    columns: SAMPLE_RESULTS_SUMMARY.columns.map((column) => ({ ...column, href: sampleSprintHref(column.name, sprints, canOpen) })),
    cards: SAMPLE_RESULTS_SUMMARY.cards.map((card) => ({ ...card, href: sampleSprintHref(card.name, sprints, canOpen) })),
  };
}
