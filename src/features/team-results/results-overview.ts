// Sonuçlar özetinin ortak yardımcıları (086): ortalama, katılım, değişim, Türkçe sayı ve ekler, ekip detayı bağlantısı.
// Saf fonksiyonlar: veritabanına bağlanmaz. Sonuçlar sayfasının ekip kartlı modeli team-summary.ts'dedir; ekip detayı
// sayfası (sprint-detail) da aynı modeli kullanır.
import { INVENTORY_ITERATION_PARAM } from "@/features/inventory-results/results-mode";

import type { OverviewRow } from "./overview-rows";

/** Ortalamaya giren satır: puan ve ağırlığı (kişi), formlar. */
type ScoreRow = Pick<OverviewRow, "average" | "people" | "submitted" | "expected">;

export type Participation = { percent: number | null; submitted: number; expected: number };

/**
 * Puan sütununun ortak alanları: sıralama (compareColumns), başlık cümlesi (headline), mini grafik (sprint-sparkline.tsx)
 * ve ekip sütunu (team-summary.ts TeamColumn) bunları kullanır.
 */
export type SprintColumn = {
  sprintId: number;
  name: string;
  /** Gösterilen dönemdeki farklı kişi sayısı ("N kişi"); bilinmiyorsa null. */
  people: number | null;
  /** Gösterilen dönemdeki puan, 2 basamak; puan yoksa null. */
  score: number | null;
  /** Önceki döneme göre fark, 2 basamak; önceki puan yoksa null. */
  delta: number | null;
  trend: "up" | "down" | "flat" | "none";
  /** Son ≤4 dönem, eskiden yeniye; sonuncusu gösterilen dönem. Puanı olmayan dönem null. */
  points: { label: string; value: number | null }[];
  /** Önceki dönemin `points` içindeki sırası; önceki puan yoksa null. */
  previousIndex: number | null;
  /** Bağlantı; verilmezse null, sütun bağlantı değildir. */
  href: string | null;
};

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

/** Ekranda görünen puan: 2 basamağa yuvarlanır; puan yoksa null. */
export const roundScore = (value: number | null | undefined) => (isScore(value) ? round(value, 2) : null);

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

/** Başlık ve alt yazının dili: ekip kartları (sonuçlar özeti) ya da sprint (varsayılan). */
export type SummaryUnit = "team" | "sprint";

const UNIT_WORDS: Record<SummaryUnit, { noun: string; plural: string; title: string; action: string }> = {
  team: { noun: "ekip", plural: "Ekiplerin", title: "Ekip", action: "Ayrıntı için ekibe tıklayın." },
  sprint: { noun: "sprint", plural: "Sprintlerin", title: "Sprint", action: "Ayrıntı için sprinte tıklayın." },
};

/**
 * Kartın başlığı, sonda nokta yok: "Üç ekip yükseldi, Çınar geriledi". Yükselen sayı yazıyla; düşen tekse adıyla,
 * birden çoksa "iki ekip geriledi". Önceki dönem yoksa (ya da hiçbirinin farkı yoksa) "Ekiplerin genel puanı"; farkı
 * olanların hepsi 0 ise "Ekip puanları değişmedi". `unit` "sprint" ise aynı cümleler sprint diliyle.
 */
export function headline(
  columns: readonly Pick<SprintColumn, "name" | "delta">[],
  hasPrevious: boolean,
  unit: SummaryUnit = "sprint",
): string {
  const words = UNIT_WORDS[unit];
  const fallback = `${words.plural} genel puanı`;
  if (!hasPrevious) return fallback;
  const compared = columns.filter((column) => isScore(column.delta));
  if (compared.length === 0) return fallback;
  const rose = compared.filter((column) => (column.delta ?? 0) > 0);
  const fell = compared.filter((column) => (column.delta ?? 0) < 0);
  if (rose.length === 0 && fell.length === 0) return `${words.title} puanları değişmedi`;

  const parts: string[] = [];
  if (rose.length > 0) parts.push(capitalize(`${countWord(rose.length)} ${words.noun} yükseldi`));
  if (fell.length === 1) parts.push(`${fell[0].name.trim()} geriledi`);
  else if (fell.length > 1) {
    const text = `${countWord(fell.length)} ${words.noun} geriledi`;
    parts.push(parts.length === 0 ? capitalize(text) : text);
  }
  return parts.join(", ");
}

/**
 * Kartın alt yazısı: "Ekiplerin genel puanı, Kasım'a göre Aralık'taki değişim. Ayrıntı için ekibe tıklayın."
 * Önceki dönem yoksa (ya da hiçbiri önceki dönemle karşılaştırılamadıysa; previousLabel null verilir): "Ekiplerin
 * genel puanı. Ayrıntı için ekibe tıklayın." `unit` "sprint" ise sprint diliyle.
 */
export function subtitle(previousLabel: string | null, currentLabel: string, unit: SummaryUnit = "sprint"): string {
  const words = UNIT_WORDS[unit];
  if (previousLabel === null) return `${words.plural} genel puanı. ${words.action}`;
  return `${words.plural} genel puanı, ${toDative(previousLabel)} göre ${toLocativeKi(currentLabel)} değişim. ${words.action}`;
}

// --- Sütunlar ve bağlantı ---------------------------------------------------------------------------------------------

/** Ekip detayı sayfalarının kökü (088): /sonuclar/ekipler/sprint/<sprintId>/ekip/<teamId>. */
const SPRINT_DETAIL_PATH = "/sonuclar/ekipler/sprint";
/** Ekip detayı adresindeki ekip bölümü: /sonuclar/ekipler/sprint/<sprintId>/ekip/<teamId>. */
const TEAM_DETAIL_SEGMENT = "ekip";
/**
 * Ekip detayı bağlantısı: sonuçlar özetindeki BÜTÜN "Ekip detayı" bağlantıları (sütunlar ve kartlar) buradan kurulur;
 * hedef sayfa değişirse yalnız burası değişir. "/sonuclar/ekipler/sprint/41/ekip/7?iterasyon=12"; dönem bilinmiyorsa
 * "?iterasyon=" yazılmaz.
 */
export function teamDetailHref(target: { sprintId: number; teamId: number; iterationId?: number | null }): string {
  const path = `${SPRINT_DETAIL_PATH}/${target.sprintId}/${TEAM_DETAIL_SEGMENT}/${target.teamId}`;
  return target.iterationId == null ? path : `${path}?${INVENTORY_ITERATION_PARAM}=${target.iterationId}`;
}

/** Değişimin yönü: yok, artış, azalış, değişmedi. */
export const trendOf = (delta: number | null): SprintColumn["trend"] =>
  delta === null ? "none" : delta > 0 ? "up" : delta < 0 ? "down" : "flat";

/** Sıralama: değişime göre büyükten küçüğe; değişimi olmayanlar sonda. Eşitlikte puan, sonra ad. */
export function compareColumns(
  a: Pick<SprintColumn, "delta" | "score" | "name">,
  b: Pick<SprintColumn, "delta" | "score" | "name">,
): number {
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
