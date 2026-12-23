// Sonuçlar sayfasının Sprint sonuçları özeti (086): genel puan ortalaması, katılım, başlık cümlesi ve sprint sütunları
// (değişim + son ≤4 dönemin mini grafiği). Saf fonksiyonlar: veritabanına bağlanmaz. Satırlar overview-rows.ts'de.
import { INVENTORY_ITERATION_PARAM, resultsModeHref } from "@/features/inventory-results/results-mode";

import { buildCompetencyChangeTable, type CompetencyChangeTable } from "./competency-changes";
import type { OverviewPeriodScore, OverviewRow, ResultsOverviewData } from "./overview-rows";

/** Ortalamaya giren satır: puan ve ağırlığı (kişi), formlar. */
type ScoreRow = Pick<OverviewRow, "average" | "people" | "submitted" | "expected">;

export type Participation = { percent: number | null; submitted: number; expected: number };

export type SprintColumn = {
  sprintId: number;
  name: string;
  /** Sprintin gösterilen dönemdeki farklı kişi sayısı ("N kişi"); bilinmiyorsa null. */
  people: number | null;
  /** Gösterilen dönemdeki puan, 2 basamak; puan yoksa null. */
  score: number | null;
  /** Önceki döneme (aynı adlı sprint) göre fark, 2 basamak; önceki puan yoksa null. */
  delta: number | null;
  trend: "up" | "down" | "flat" | "none";
  /** Son ≤4 dönem, eskiden yeniye; sonuncusu gösterilen dönem. Puanı olmayan dönem null. */
  points: { label: string; value: number | null }[];
  /** Önceki dönemin `points` içindeki sırası; önceki puan yoksa null. */
  previousIndex: number | null;
  /** Sprint detayı bağlantısı (sprintDetailHref; örnek veride sampleSprintDetailHref); null ise sütun bağlantı değildir. */
  href: string | null;
};

/**
 * Büyük kartın altındaki sprint puan kartı: sütunla aynı değerler, ayrıca sprintin gösterilen dönemdeki katılımı
 * ("Katılım %92 · 24 / 26 form").
 */
export type SprintCard = SprintColumn & { participation: Participation };

export type ResultsSummaryModel = {
  average: number | null;
  averageDelta: number | null;
  /** Önceki dönemin genel puanı: o dönemin bütün yayımlanmış sprintlerinden (eşleşen sprintlerle sınırlı değil). */
  previousAverage: number | null;
  /** "Kasım'da 4,08": özet satırındaki gri yazı (ek ünlü uyumuyla); önceki puan yoksa null. */
  previousCaption: string | null;
  participation: Participation;
  headline: string;
  subtitle: string;
  sprintCount: number;
  peopleCount: number | null;
  columns: SprintColumn[];
  /** Sprint puan kartları, doğal sırada (sprint başlangıcı; overview-rows.ts'deki çizgi sırası), değişime göre değil. */
  cards: SprintCard[];
  /**
   * Kartların altındaki yetkinlik değişimi tablosu (competency-changes.ts): sütunlar kartların sırası ve değerleriyle.
   * Yetkinlik puanı yoksa ya da önceki dönem yoksa null (tablo gösterilmez).
   */
  competencyChanges: CompetencyChangeTable | null;
};

export type SummaryOptions = {
  /**
   * Eski seçenek (088 öncesi: program ekibi sprint değerlendirmeleri sayfasına giderdi). Artık bütün roller sprint
   * detayı sayfasına gider (sprintDetailHref); değer yok sayılır.
   */
  canOpenSprintPage?: boolean;
  /** Sütun ve kart bağlantısı; verilmezse sprintDetailHref. Örnek veri ornek-<slug> sayfasına bağlar (sample-overview.ts). */
  sprintHref?: (sprint: { sprintId: number; name: string }) => string;
};

const MAX_SPARK_PERIODS = 4;
const MINUS = "\u2212";

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * factor) / factor;
  // -0 yerine 0 döndür.
  return rounded === 0 ? 0 : rounded;
}

function isScore(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

const round2 = (value: number | null | undefined) => (isScore(value) ? round(value, 2) : null);

/**
 * Boş olmayan ortalamaların kişi sayısına göre ağırlıklı ortalaması, 2 basamağa yuvarlanır (Σ toplam ÷ Σ sayı ile
 * aynı). Ağırlıkların toplamı 0 ise düz ortalama alınır. Değer yoksa null.
 */
export function overallAverage(rows: readonly Pick<ScoreRow, "average" | "people">[]): number | null {
  const scored = rows.flatMap((row) => (isScore(row.average) ? [{ average: row.average, people: row.people }] : []));
  if (scored.length === 0) return null;

  const weight = (row: { people: number }) => (Number.isFinite(row.people) && row.people > 0 ? row.people : 0);
  const totalWeight = scored.reduce((sum, row) => sum + weight(row), 0);

  if (totalWeight === 0) {
    const sum = scored.reduce((acc, row) => acc + row.average, 0);
    return round(sum / scored.length, 2);
  }
  const weightedSum = scored.reduce((acc, row) => acc + row.average * weight(row), 0);
  return round(weightedSum / totalWeight, 2);
}

/** Gönderilen / beklenen form toplamları ve tam sayı yüzde; beklenen 0 ise yüzde null. */
export function participation(rows: readonly Pick<ScoreRow, "submitted" | "expected">[]): Participation {
  const submitted = rows.reduce((sum, row) => sum + (Number.isFinite(row.submitted) ? row.submitted : 0), 0);
  const expected = rows.reduce((sum, row) => sum + (Number.isFinite(row.expected) ? row.expected : 0), 0);
  const percent = expected > 0 ? Math.round((submitted / expected) * 100) : null;
  return { percent, submitted, expected };
}

/** current - previous, 2 basamağa yuvarlanır; iki taraftan biri boşsa null. */
export function scoreDelta(current: number | null, previous: number | null): number | null {
  if (!isScore(current) || !isScore(previous)) return null;
  return round(current - previous, 2);
}

/** Türkçe 2 basamaklı ondalık: 4.15 → "4,15". */
export function formatScore(n: number): string {
  return round(n, 2).toFixed(2).replace(".", ",");
}

/** İşaretli değişim: 0.14 → "+0,14", -0.1 → "−0,10" (U+2212), 0 → "0,00". */
export function formatSignedDelta(n: number): string {
  const value = round(n, 2);
  if (value > 0) return `+${formatScore(value)}`;
  if (value < 0) return `${MINUS}${formatScore(-value)}`;
  return formatScore(0);
}

// --- Türkçe ekler: "Kasım'a", "Aralık'taki", "Ekim'de", "Güz 2026'ya" --------------------------------------------

const UNITS = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TENS = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];
const BACK_VOWELS = "aıou";
const VOWELS = "aıoueiöü";
const VOICELESS = "fstkçşhp";

/** Ekin uyacağı son sözcük; sayıyla bitiyorsa sayının okunuşundaki son sözcük ("2026" → "altı"). */
function spokenTail(label: string): string {
  const digits = /(\d+)$/.exec(label)?.[1];
  if (digits === undefined) return label.toLocaleLowerCase("tr");
  const n = digits.replace(/^0+/, "");
  if (n === "") return "sıfır";
  const digit = (fromEnd: number) => Number(n.at(-fromEnd) ?? "0");
  if (digit(1) !== 0) return UNITS[digit(1)];
  if (digit(2) !== 0) return TENS[digit(2)];
  if (digit(3) !== 0) return "yüz";
  return n.length <= 6 ? "bin" : "milyon";
}

function suffix(label: string, kind: "dative" | "locative" | "locativeKi" | "ablative"): string {
  const tail = spokenTail(label.trim());
  const lastVowel = [...tail].toReversed().find((char) => VOWELS.includes(char)) ?? "e";
  const back = BACK_VOWELS.includes(lastVowel);
  const last = tail.at(-1) ?? "";
  const a = back ? "a" : "e";
  if (kind === "dative") return `${label.trim()}'${VOWELS.includes(last) ? "y" : ""}${a}`;
  const locative = `${VOICELESS.includes(last) ? "t" : "d"}${a}`;
  if (kind === "ablative") return `${label.trim()}'${locative}n`;
  return `${label.trim()}'${locative}${kind === "locativeKi" ? "ki" : ""}`;
}

/** Yönelme eki: "Kasım" → "Kasım'a", "Ekim" → "Ekim'e", "Güz 2026" → "Güz 2026'ya". */
export const toDative = (label: string) => suffix(label, "dative");
/** Bulunma eki: "Kasım" → "Kasım'da", "Aralık" → "Aralık'ta". */
export const toLocative = (label: string) => suffix(label, "locative");
/** Bulunma + -ki: "Aralık" → "Aralık'taki", "Kasım" → "Kasım'daki". */
export const toLocativeKi = (label: string) => suffix(label, "locativeKi");
/** Ayrılma eki: "Eylül" → "Eylül'den", "Kasım" → "Kasım'dan", "Aralık" → "Aralık'tan", "Güz 2026" → "Güz 2026'dan". */
export const toAblative = (label: string) => suffix(label, "ablative");

// --- Başlık ve alt yazı ------------------------------------------------------------------------------------------

const COUNT_WORDS = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on"];

function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

function capitalize(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toLocaleUpperCase("tr") + text.slice(1);
}

/**
 * Kartın başlığı, sonda nokta yok: "Üç sprint yükseldi, Günlük geriledi". Yükselen sayı yazıyla; düşen tek sprintse
 * adıyla, birden çoksa "iki sprint geriledi". Önceki dönem yoksa (ya da hiçbir sprintin farkı yoksa) "Sprintlerin genel
 * puanı"; farkı olanların hepsi 0 ise "Sprint puanları değişmedi".
 */
export function headline(columns: readonly Pick<SprintColumn, "name" | "delta">[], hasPrevious: boolean): string {
  const fallback = "Sprintlerin genel puanı";
  if (!hasPrevious) return fallback;
  const compared = columns.filter((column) => isScore(column.delta));
  if (compared.length === 0) return fallback;
  const rose = compared.filter((column) => (column.delta ?? 0) > 0);
  const fell = compared.filter((column) => (column.delta ?? 0) < 0);
  if (rose.length === 0 && fell.length === 0) return "Sprint puanları değişmedi";

  const parts: string[] = [];
  if (rose.length > 0) parts.push(capitalize(`${countWord(rose.length)} sprint yükseldi`));
  if (fell.length === 1) parts.push(`${fell[0].name.trim()} geriledi`);
  else if (fell.length > 1) {
    const text = `${countWord(fell.length)} sprint geriledi`;
    parts.push(parts.length === 0 ? capitalize(text) : text);
  }
  return parts.join(", ");
}

/**
 * Kartın alt yazısı: "Sprintlerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için sprinte tıklayın."
 * Önceki dönem yoksa (ya da hiçbir sprint önceki dönemle eşleşmediyse; previousLabel null verilir): "Sprintlerin
 * genel puanı. Ayrıntı için sprinte tıklayın."
 */
export function subtitle(previousLabel: string | null, currentLabel: string): string {
  const action = "Ayrıntı için sprinte tıklayın.";
  if (previousLabel === null) return `Sprintlerin genel puanı. ${action}`;
  return `Sprintlerin genel puanı, ${toDative(previousLabel)} göre ${toLocativeKi(currentLabel)} değişim. ${action}`;
}

// --- Sütunlar ve model ---------------------------------------------------------------------------------------------

/** Sprint detayı sayfası (088): /sonuclar/ekipler/sprint/[key]. */
export const SPRINT_DETAIL_PATH = "/sonuclar/ekipler/sprint";
/** Örnek sprint detayı anahtarının öneki: "ornek-360-degerlendirme". */
export const SAMPLE_SPRINT_KEY_PREFIX = "ornek-";

const SLUG_LETTERS: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

/** Sprint adından adres parçası: "360 Değerlendirme" → "360-degerlendirme", "Program İzleme" → "program-izleme". */
export function sprintSlug(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (char) => SLUG_LETTERS[char] ?? char)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Sprint detayı bağlantısı: bu ekrandaki BÜTÜN gerçek "sprint detayı" bağlantıları (sütunlar ve kartlar) buradan kurulur;
 * hedef sayfa değişirse yalnız burası değişir. "/sonuclar/ekipler/sprint/41?iterasyon=12"; dönem bilinmiyorsa
 * "?iterasyon=" yazılmaz. Sprint bilinmiyorsa (null) Sonuçlar sayfası. Örnek veri sampleSprintDetailHref'i kullanır.
 */
export function sprintDetailHref(sprintId: number | null, iterationId: number | null): string {
  if (sprintId === null) return resultsModeHref("sprint");
  const path = `${SPRINT_DETAIL_PATH}/${sprintId}`;
  return iterationId === null ? path : `${path}?${INVENTORY_ITERATION_PARAM}=${iterationId}`;
}

/** Örnek sprintin detayı: "360 Değerlendirme" → "/sonuclar/ekipler/sprint/ornek-360-degerlendirme". */
export function sampleSprintDetailHref(name: string): string {
  return `${SPRINT_DETAIL_PATH}/${SAMPLE_SPRINT_KEY_PREFIX}${sprintSlug(name)}`;
}

/** Sprintin önceki dönem puanı, gri yazı: "Kasım'da 4,20"; önceki dönem ya da puanı yoksa null. */
export function sprintPreviousCaption(
  column: Pick<SprintColumn, "points" | "previousIndex">,
  previousLabel: string | null,
): string | null {
  if (previousLabel === null || column.previousIndex === null) return null;
  const value = column.points[column.previousIndex]?.value ?? null;
  return value === null ? null : `${toLocative(previousLabel)} ${formatScore(value)}`;
}

const TREND_OF = (delta: number | null): SprintColumn["trend"] =>
  delta === null ? "none" : delta > 0 ? "up" : delta < 0 ? "down" : "flat";

/** Sıralama: değişime göre büyükten küçüğe; değişimi olmayanlar sonda. Eşitlikte puan, sonra ad. */
function compareColumns(a: SprintColumn, b: SprintColumn): number {
  if (a.delta !== b.delta) {
    if (a.delta === null) return 1;
    if (b.delta === null) return -1;
    return b.delta - a.delta;
  }
  if (a.score !== b.score) {
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return b.score - a.score;
  }
  return a.name.localeCompare(b.name, "tr");
}

/**
 * Ekranın modeli. Değişimler aynı adlı sprintin bir önceki dönemine (iterasyon) göredir; ekranda görünen puanlar
 * tutarlı olsun diye 2 basamağa yuvarlanmış puanların farkıdır.
 */
export function buildResultsSummaryModel(data: ResultsOverviewData, options: SummaryOptions = {}): ResultsSummaryModel {
  const periods = data.periods;
  const currentIndex = periods.findIndex((period) => period.iterationId === data.iterationId);
  const current = periods[currentIndex] ?? { iterationId: data.iterationId, label: data.iterationName, shortLabel: data.iterationName };
  const previous = currentIndex > 0 ? periods[currentIndex - 1] : null;
  const rowsOf = (iterationId: number) => data.rows.filter((row) => row.iterationId === iterationId);
  // Dönemin genel puanı bütün yayımlanmış sprintlerinden (periodScores); yoksa (örnek veri) dönemin satırlarından.
  // İkisi de kişi sayısına göre ağırlıklı (overallAverage = Σ toplam ÷ Σ sayı, sprintScore ile aynı kural).
  const scoresOf = (iterationId: number): readonly Pick<OverviewPeriodScore, "average" | "people">[] =>
    data.periodScores?.filter((score) => score.iterationId === iterationId) ?? rowsOf(iterationId);

  const currentRows = rowsOf(current.iterationId);
  const average = overallAverage(scoresOf(current.iterationId));
  const previousAverage = previous ? overallAverage(scoresOf(previous.iterationId)) : null;

  const kept = periods.slice(Math.max(0, currentIndex + 1 - MAX_SPARK_PERIODS), currentIndex + 1);
  const previousPointIndex = previous ? kept.length - 2 : null;

  // Satırlar sprint başlangıcı sırasındadır (overview-rows.ts): kartlar bu sırayı korur, sütunlar değişime göre dizilir.
  const unsorted = currentRows.map((row): SprintColumn => {
    const points = kept.map((period) => ({
      label: period.shortLabel,
      value: round2(data.rows.find((item) => item.iterationId === period.iterationId && item.sprintId === row.sprintId)?.average),
    }));
    const score = round2(row.average);
    const previousValue = previousPointIndex === null ? null : (points[previousPointIndex]?.value ?? null);
    const delta = scoreDelta(score, previousValue);
    return {
      sprintId: row.sprintId,
      name: row.sprintName,
      people: row.distinctPeople,
      score,
      delta,
      trend: TREND_OF(delta),
      points,
      previousIndex: previousValue === null ? null : previousPointIndex,
      href: options.sprintHref
        ? options.sprintHref({ sprintId: row.sprintId, name: row.sprintName })
        : sprintDetailHref(row.sprintId, data.iterationId),
    };
  });
  const columns = unsorted.toSorted(compareColumns);
  // Hiçbir sprint önceki dönemle eşleşmediyse (bütün farklar boş) alt yazı karşılaştırma söylemez.
  const compared = columns.some((column) => column.delta !== null);
  const cards = unsorted.map((column, index): SprintCard => ({ ...column, participation: participation([currentRows[index]]) }));
  const competencyChanges = buildCompetencyChangeTable({
    sprints: cards.map((card) => ({
      sprintId: card.sprintId,
      name: card.name,
      score: card.score,
      delta: card.delta,
      previousCaption: sprintPreviousCaption(card, previous?.label ?? null),
    })),
    rows: data.competencyRows ?? [],
    currentIterationId: current.iterationId,
    previousIterationId: previous?.iterationId ?? null,
  });

  return {
    average,
    averageDelta: scoreDelta(average, previousAverage),
    previousAverage,
    previousCaption: previous && previousAverage !== null ? `${toLocative(previous.label)} ${formatScore(previousAverage)}` : null,
    participation: participation(currentRows),
    headline: headline(columns, previous !== null),
    subtitle: subtitle(previous && compared ? previous.label : null, current.label),
    sprintCount: columns.length,
    peopleCount: data.peopleCount,
    columns,
    cards,
    competencyChanges,
  };
}
