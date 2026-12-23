// Ekip detayı sayfasının (088; sprint + ekip) metinleri: içgörü maddeleri (trend, güçlü alan, dikkat), yetkinlik
// değişimi başlık cümlesi, ekipler arası sıra alt yazısı, "Puanı yükselen kişi" kartı ve öneriler. Saf fonksiyonlar: veritabanına bağlanmaz.
// Türkçe ekler sonuçlar özetindeki yardımcılardan (toLocative, toDative, toAblative) gelir; ondalık virgül formatScore.
import {
  formatScore,
  formatSignedDelta,
  toAblative,
  toDative,
  toLocative,
  toLocativeKi,
} from "@/features/team-results/results-overview";

import type {
  TeamDetailCompetencyChangeRow,
  TeamDetailInsight,
  TeamDetailRecommendation,
  TeamDetailTrendPoint,
} from "./model";

const isScore = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

const COUNT_WORDS = ["sıfır", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on"];

function capitalize(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toLocaleUpperCase("tr") + text.slice(1);
}

const compareName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "tr");

// --- Türkçe ekler (kişi adı, yetkinlik adı, sayı) --------------------------------------------------------------------

const VOWELS = "aıoueiöü";

/** Dört yönlü ünlü uyumu: son ünlü a/ı → ı, e/i → i, o/u → u, ö/ü → ü. */
function narrowVowel(word: string): string {
  const last = [...word.toLocaleLowerCase("tr")].toReversed().find((char) => VOWELS.includes(char)) ?? "e";
  if ("aı".includes(last)) return "ı";
  if ("ei".includes(last)) return "i";
  if ("ou".includes(last)) return "u";
  return "ü";
}

/** İlgi eki: "Zeynep Demir" → "Zeynep Demir'in", "Ayşe Kaya" → "Ayşe Kaya'nın", "Can Öztürk" → "Can Öztürk'ün". */
export function toGenitive(name: string): string {
  const trimmed = name.trim();
  const last = trimmed.toLocaleLowerCase("tr").at(-1) ?? "";
  const vowel = narrowVowel(trimmed);
  return `${trimmed}'${VOWELS.includes(last) ? `n${vowel}n` : `${vowel}n`}`;
}

const UNITS = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TENS = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];

/** Sayının okunuşundaki son sözcük: 5 → "beş", 20 → "yirmi", 100 → "yüz". */
function spokenNumberTail(n: number): string {
  const digits = String(Math.abs(Math.trunc(n)));
  if (/^0+$/.test(digits)) return "sıfır";
  const digit = (fromEnd: number) => Number(digits.at(-fromEnd) ?? "0");
  if (digit(1) !== 0) return UNITS[digit(1)];
  if (digit(2) !== 0) return TENS[digit(2)];
  if (digit(3) !== 0) return "yüz";
  return "bin";
}

/** Sayıya iyelik eki: 5 → "5'i", 6 → "6'sı", 3 → "3'ü", 2 → "2'si", 10 → "10'u". */
export function countPossessive(n: number): string {
  const tail = spokenNumberTail(n);
  const vowel = narrowVowel(tail);
  return `${n}'${VOWELS.includes(tail.at(-1) ?? "") ? "s" : ""}${vowel}`;
}

/**
 * Yetkinlik adı birden çok sözcüklüyse ve ünlüyle (ı, i, u, ü) bitiyorsa tamlamadır ("Takım çalışması"): ek "n" ile
 * gelir ("Takım çalışması'nda").
 */
function isCompound(name: string): boolean {
  const trimmed = name.trim();
  return /\s/.test(trimmed) && "ıiuü".includes(trimmed.toLocaleLowerCase("tr").at(-1) ?? "");
}

/**
 * Ekin kesme işaretini (sondaki kesme işareti) verilen metinle değiştirir. Adın içindeki kesme işaretine dokunmaz:
 * "Kod'u okuma'da" → "Kod'u okumada".
 */
function replaceSuffixApostrophe(text: string, replacement: string): string {
  const index = text.lastIndexOf("'");
  return index < 0 ? text : `${text.slice(0, index)}${replacement}${text.slice(index + 1)}`;
}

/** Yetkinlik adına bulunma eki, kesme işaretiyle: "Problem çözme'de", "Takım çalışması'nda", "İletişim'de". */
export function competencyLocative(name: string): string {
  const text = toLocative(name);
  return isCompound(name) ? replaceSuffixApostrophe(text, "'n") : text;
}

/** Yetkinlik adına "-deki", kesme işaretsiz: "Problem çözmedeki", "Takım çalışmasındaki", "Teknik yetkinlikteki". */
export function competencyLocativeKi(name: string): string {
  const text = toLocativeKi(name);
  return replaceSuffixApostrophe(text, isCompound(name) ? "n" : "");
}

// --- Trend içgörüsü --------------------------------------------------------------------------------------------------

export type RankedTeam = { teamId: number; name: string; score: number };

/**
 * Ekibin aynı sprintteki ekipler arasındaki sırası: puanı büyükten küçüğe; eşit puanda ekip adı, sonra ekip kimliği
 * (kararlı sıra). Puansız ekip sıraya girmez; ekip listede yoksa ya da puanı yoksa null. Konum 1'den başlar.
 */
export function teamRank(
  teamId: number,
  teams: readonly { teamId: number; name: string; score: number | null }[],
): { position: number; ranked: RankedTeam[] } | null {
  const ranked = teams
    .flatMap((team) => (isScore(team.score) ? [{ teamId: team.teamId, name: team.name, score: team.score }] : []))
    .toSorted((a, b) => b.score - a.score || compareName(a, b) || a.teamId - b.teamId);
  const index = ranked.findIndex((team) => team.teamId === teamId);
  return index < 0 ? null : { position: index + 1, ranked };
}

/**
 * "Ekipler arası sıra" kartının alt yazısı: birinciyse ikinci ekip ("Ardıç 4,19 ile ikinci"), değilse birinci
 * ("Birinci: Çınar 4,31"). Sprintte tek ekip varsa "Bu sprintin tek ekibi".
 */
export function rankCaption(ranked: readonly RankedTeam[], position: number): string {
  if (ranked.length <= 1) return "Bu sprintin tek ekibi";
  if (position === 1) {
    const second = ranked[1];
    return `${second.name} ${formatScore(second.score)} ile ikinci`;
  }
  const first = ranked[0];
  return `Birinci: ${first.name} ${formatScore(first.score)}`;
}

/** Trend açıklamasının sıra cümlesi: "Bu sprintte 4 ekip içinde en yüksek puan Çınar'da." */
export function rankSentence(teamName: string, position: number, total: number): string | null {
  if (total <= 1) return null;
  if (position === 1) return `Bu sprintte ${total} ekip içinde en yüksek puan ${toLocative(teamName)}.`;
  if (position === total) return `Bu sprintte ${total} ekip içinde en düşük puan ${toLocative(teamName)}.`;
  return `Bu sprintte ${total} ekip içinde ${position}. sırada.`;
}

/**
 * Trend maddesi: son noktadan geriye aynı yönde süren seri. Seri 3 ve daha uzun noktaysa "Dört dönemdir yükseliyor" /
 * "Üç dönemdir düşüyor" (açıklama "Eylül'den bu yana +0,21 puan."), yalnız son iki noktaysa "Bu dönem yükseldi" /
 * "Bu dönem düştü" ("Kasım'a göre +0,11 puan."). Ekipler arası sıra cümlesi eklenir. Önceki puan yoksa ya da puan değişmediyse null.
 * Noktalar eskiden yeniye, etiketler cümledeki dönem adlarıdır ("Eylül").
 */
export function trendInsight(input: {
  teamName: string;
  points: readonly TeamDetailTrendPoint[];
  rank: { position: number; total: number } | null;
}): TeamDetailInsight | null {
  const { points } = input;
  const last = points.length - 1;
  const current = points[last]?.value;
  const previous = points[last - 1]?.value;
  if (!isScore(current) || !isScore(previous) || current === previous) return null;
  const up = current > previous;

  let start = last - 1;
  while (start > 0) {
    const before = points[start - 1].value;
    const at = points[start].value;
    if (!isScore(before) || !isScore(at) || (up ? !(at > before) : !(at < before))) break;
    start -= 1;
  }
  const length = last - start + 1;
  const startValue = points[start].value ?? previous;
  const change = `${formatSignedDelta(current - startValue)} puan.`;

  const title =
    length >= 3
      ? `${capitalize(COUNT_WORDS[length] ?? String(length))} dönemdir ${up ? "yükseliyor" : "düşüyor"}`
      : `Bu dönem ${up ? "yükseldi" : "düştü"}`;
  const since =
    length >= 3 ? `${toAblative(points[start].label)} bu yana ${change}` : `${toDative(points[start].label)} göre ${change}`;
  const rank = input.rank ? rankSentence(input.teamName, input.rank.position, input.rank.total) : null;
  return { kind: up ? "trend-up" : "trend-down", title, body: rank ? `${since} ${rank}` : since };
}

// --- Yetkinlik içgörüleri ----------------------------------------------------------------------------------------------

type CompetencyRow = Pick<TeamDetailCompetencyChangeRow, "name" | "current" | "delta">;
type ScoredRow = { name: string; current: number; delta: number | null };

function scoredRows(rows: readonly CompetencyRow[]): ScoredRow[] {
  return rows.flatMap((row) => (isScore(row.current) ? [{ name: row.name, current: row.current, delta: row.delta }] : []));
}

const highest = (rows: readonly ScoredRow[]) => rows.toSorted((a, b) => b.current - a.current || compareName(a, b))[0];
const lowest = (rows: readonly ScoredRow[]) => rows.toSorted((a, b) => a.current - b.current || compareName(a, b))[0];

/** En büyük artış (değişimi > 0 olan); yoksa undefined. */
function biggestIncrease<T extends { name: string; delta: number | null }>(rows: readonly T[]): (T & { delta: number }) | undefined {
  return rows
    .filter((row): row is T & { delta: number } => isScore(row.delta) && row.delta > 0)
    .toSorted((a, b) => b.delta - a.delta || compareName(a, b))[0];
}

/**
 * Güçlü alan: en yüksek puanlı yetkinlik. "En güçlü alan: Takım çalışması (4,52)"; açıklama en büyük artış ("En büyük
 * artış ise Problem çözme'de: +0,22."). Puan yoksa null.
 */
export function strengthInsight(rows: readonly CompetencyRow[]): TeamDetailInsight | null {
  const scored = scoredRows(rows);
  if (scored.length === 0) return null;
  const strongest = highest(scored);
  const increase = biggestIncrease(scored);
  let body = "Ekibin en yüksek puanlı yetkinliği.";
  if (increase && increase.name === strongest.name) {
    body = `Bu dönemin en büyük artışı da bu alanda: ${formatSignedDelta(increase.delta)}.`;
  } else if (increase) {
    body = `En büyük artış ise ${competencyLocative(increase.name)}: ${formatSignedDelta(increase.delta)}.`;
  }
  return { kind: "strength", title: `En güçlü alan: ${strongest.name} (${formatScore(strongest.current)})`, body };
}

/**
 * Dikkat maddesi: bu dönem düşen yetkinlik (birden çoksa en çok düşen); düşen yoksa en düşük puanlı yetkinlik.
 * "Dikkat: Geri bildirime açıklık" / "Ekibin en düşük puanı (3,94) ve bu dönem düşen tek yetkinlik (−0,05)."
 * İkiden az yetkinlik varsa null (güçlü alanla aynı olurdu).
 */
export function attentionInsight(rows: readonly CompetencyRow[]): TeamDetailInsight | null {
  const scored = scoredRows(rows);
  if (scored.length < 2) return null;
  const weakest = lowest(scored);
  const falling = scored
    .filter((row): row is ScoredRow & { delta: number } => isScore(row.delta) && row.delta < 0)
    .toSorted((a, b) => a.delta - b.delta || a.current - b.current || compareName(a, b));

  const title = (name: string) => `Dikkat: ${name}`;
  const score = (row: ScoredRow) => formatScore(row.current);

  if (falling.length > 0) {
    const target = falling[0];
    const fall = falling.length === 1 ? "bu dönem düşen tek yetkinlik" : "bu dönem en çok düşen yetkinlik";
    const delta = formatSignedDelta(target.delta);
    const body =
      target.name === weakest.name
        ? `Ekibin en düşük puanı (${score(target)}) ve ${fall} (${delta}).`
        : `${capitalize(fall)} (${delta}). Puanı ${score(target)}.`;
    return { kind: "attention", title: title(target.name), body };
  }
  const body =
    isScore(weakest.delta) && weakest.delta > 0
      ? `Ekibin en düşük puanı (${score(weakest)}). Artış var (${formatSignedDelta(weakest.delta)}) ama hâlâ en düşük alan.`
      : `Ekibin en düşük puanı (${score(weakest)}).`;
  return { kind: "attention", title: title(weakest.name), body };
}

/**
 * Yetkinlik değişimi kartının başlık cümlesi: "6 yetkinliğin 5'i arttı. En büyük artış: Problem çözme (0,22 puan).
 * Düşen: Geri bildirime açıklık (0,05 puan)." İkiden çok yetkinlik düştüyse yalnız en çok düşen yazılır ("En çok
 * düşen: …"). Karşılaştırılan yetkinlik yoksa null.
 */
export function competencyHeadline(rows: readonly Pick<TeamDetailCompetencyChangeRow, "name" | "delta">[]): string | null {
  const compared = rows.filter((row): row is typeof row & { delta: number } => isScore(row.delta));
  if (compared.length === 0) return null;
  const rose = compared.filter((row) => row.delta > 0);
  const fell = compared
    .filter((row) => row.delta < 0)
    .toSorted((a, b) => a.delta - b.delta || compareName(a, b));

  const total = compared.length;
  let first: string;
  if (total === 1) {
    const only = compared[0];
    first = `${only.name} ${only.delta > 0 ? "arttı" : only.delta < 0 ? "azaldı" : "değişmedi"}.`;
  } else if (rose.length === total) first = `${total} yetkinliğin hepsi arttı.`;
  else if (rose.length === 0) first = `${total} yetkinliğin hiçbiri artmadı.`;
  else first = `${total} yetkinliğin ${countPossessive(rose.length)} arttı.`;

  const parts = [first];
  const increase = biggestIncrease(compared);
  if (increase && total > 1) parts.push(`En büyük artış: ${increase.name} (${formatScore(increase.delta)} puan).`);
  const fellText = (row: (typeof fell)[number]) => `${row.name} (${formatScore(-row.delta)} puan)`;
  if (fell.length > 2 && total > 1) parts.push(`En çok düşen: ${fellText(fell[0])}.`);
  else if (fell.length > 0 && total > 1) parts.push(`Düşen: ${fell.map(fellText).join(", ")}.`);
  return parts.join(" ");
}

// --- Kişiler ---------------------------------------------------------------------------------------------------------

/** Kişinin genel puanı: gösterilen ve önceki dönem. Ad okunamadıysa null. */
export type TeamDetailPerson = { name: string | null; current: number | null; previous: number | null };

type ComparedPerson = { name: string | null; current: number; previous: number; delta: number };

function comparedPeople(people: readonly TeamDetailPerson[]): ComparedPerson[] {
  return people.flatMap((person) =>
    isScore(person.current) && isScore(person.previous)
      ? [{ ...person, current: person.current, previous: person.previous, delta: roundDelta(person.current, person.previous) }]
      : [],
  );
}

function roundDelta(current: number, previous: number): number {
  const round2 = (value: number) => Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
  const delta = round2(round2(current) - round2(previous));
  return delta === 0 ? 0 : delta;
}

const nameOrder = (a: { name: string | null }, b: { name: string | null }) => (a.name ?? "").localeCompare(b.name ?? "", "tr");

/**
 * "Puanı yükselen kişi" kartı: iki dönemde de puanı olan kişilerden puanı artanlar ("6 / 6"). Alt yazı en büyük artış
 * ("En büyük artış: Zeynep Demir +0,32"); ad yoksa (direktör kişi adı görmez, ADR-0005) ya da artan yoksa yalnız
 * karşılaştırılan dönem ("Kasım'a göre"; dönem verilmezse null). Önceki dönemle karşılaştırılan kişi yoksa null (kart
 * gizlenir).
 */
export function improvedPeopleStat(
  people: readonly TeamDetailPerson[] | null,
  previousLabel: string | null = null,
): { improved: number; total: number; caption: string | null } | null {
  if (people === null) return null;
  const compared = comparedPeople(people);
  if (compared.length === 0) return null;
  const improved = compared.filter((person) => person.delta > 0);
  const best = improved.toSorted((a, b) => b.delta - a.delta || nameOrder(a, b))[0];
  const fallback = previousLabel === null ? null : `${toDative(previousLabel)} göre`;
  return {
    improved: improved.length,
    total: compared.length,
    caption: best?.name ? `En büyük artış: ${best.name} ${formatSignedDelta(best.delta)}` : fallback,
  };
}

// --- Öneriler --------------------------------------------------------------------------------------------------------

const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");

/** Bilinen yetkinlikler için öneri şablonu (ada göre, büyük/küçük harf yok sayılır). */
const FOCUS_TEMPLATES: ReadonlyMap<string, TeamDetailRecommendation> = new Map(
  [
    {
      name: "Geri bildirime açıklık",
      title: "Geri bildirim kültürüne odaklanın",
      body: "Sprint sonlarında kısa geri bildirim turları planlayın; mentorlar örnek olsun ve gelen geri bildirimin nasıl uygulandığını birlikte konuşun.",
    },
    {
      name: "Problem çözme",
      title: "Problem çözme pratiğini artırın",
      body: "Gerçek bir sorunu birlikte çözen kısa atölyeler planlayın; çözüm adımlarını ekip içinde paylaşın.",
    },
    {
      name: "İletişim",
      title: "Ekip içi iletişimi güçlendirin",
      body: "Günlük kısa toplantılarda engelleri açıkça konuşun; alınan kararları yazılı olarak paylaşın.",
    },
    {
      name: "Takım çalışması",
      title: "Takım çalışmasını destekleyin",
      body: "Ortak hedefli küçük görevler verin; eşli çalışmayı ve görev paylaşımını teşvik edin.",
    },
    {
      name: "Sorumluluk alma",
      title: "Sorumluluk almayı teşvik edin",
      body: "Her işin net bir sahibi olsun; sprint sonunda herkes kendi işinin sonucunu kısaca anlatsın.",
    },
    {
      name: "Teknik yetkinlik",
      title: "Teknik gelişimi destekleyin",
      body: "Kod incelemesi ve eşli çalışmayla bilgi paylaşımını artırın; ihtiyaç duyulan konularda kısa eğitimler planlayın.",
    },
  ].map((item) => [nameKey(item.name), { title: item.title, body: item.body }]),
);

/** En düşük puanlı yetkinliğe odak önerisi: bilinen yetkinlikte şablon, değilse genel cümle. */
export function focusRecommendation(name: string, score: number): TeamDetailRecommendation {
  return (
    FOCUS_TEMPLATES.get(nameKey(name)) ?? {
      title: `${name.trim()} alanına odaklanın`,
      body: `Ekibin en düşük puanlı yetkinliği (${formatScore(score)}). Bir sonraki sprint için bu alanda somut bir hedef belirleyin.`,
    }
  );
}

/**
 * Öneriler (en çok 3), sırayla:
 * 1. En düşük puanlı yetkinliğe odak (focusRecommendation).
 * 2. En düşük puanlı kişiyle birebir: "Can Öztürk ile birebir görüşün" / "Ekibin en düşük puanı (3,90). Artış var
 *    (+0,12) ama destek planı netleşmeli." Kişi verisi (adıyla, en az iki kişi) yoksa atlanır; direktörde kişi adı
 *    okunmadığı için (ADR-0005) bu madde hiç çıkmaz.
 * 3. Başarıyı görünür kılın: en büyük yetkinlik artışı ve en çok yükselen kişi ("Problem çözmedeki artışı ekip
 *    toplantısında paylaşın; Zeynep Demir'in gelişimini takdir edin."). İkisi de yoksa atlanır.
 */
export function buildRecommendations(input: {
  competencies: readonly CompetencyRow[];
  people: readonly TeamDetailPerson[] | null;
}): TeamDetailRecommendation[] {
  const recommendations: TeamDetailRecommendation[] = [];
  const scored = scoredRows(input.competencies);
  if (scored.length > 0) {
    const weakest = lowest(scored);
    recommendations.push(focusRecommendation(weakest.name, weakest.current));
  }

  const named = (input.people ?? []).flatMap((person) =>
    person.name !== null && person.name.trim() !== "" && isScore(person.current)
      ? [{ name: person.name.trim(), current: person.current, previous: person.previous }]
      : [],
  );
  if (named.length >= 2) {
    const person = named.toSorted((a, b) => a.current - b.current || a.name.localeCompare(b.name, "tr"))[0];
    const delta = isScore(person.previous) ? roundDelta(person.current, person.previous) : null;
    const score = formatScore(person.current);
    let body = `Ekibin en düşük puanı (${score}). Destek planı netleşmeli.`;
    if (delta !== null && delta > 0) {
      body = `Ekibin en düşük puanı (${score}). Artış var (${formatSignedDelta(delta)}) ama destek planı netleşmeli.`;
    } else if (delta !== null && delta < 0) {
      body = `Ekibin en düşük puanı (${score}) ve bu dönem düştü (${formatSignedDelta(delta)}). Destek planı netleşmeli.`;
    }
    recommendations.push({ title: `${person.name} ile birebir görüşün`, body });
  }

  const increase = biggestIncrease(scored);
  const riser = comparedPeople(named)
    .filter((person) => person.delta > 0)
    .toSorted((a, b) => b.delta - a.delta || nameOrder(a, b))[0];
  const praise = riser?.name ? `${toGenitive(riser.name)} gelişimini takdir edin` : null;
  if (increase) {
    const share = `${competencyLocativeKi(increase.name)} artışı ekip toplantısında paylaşın`;
    recommendations.push({ title: "Başarıyı görünür kılın", body: praise ? `${share}; ${praise}.` : `${share}.` });
  } else if (praise) {
    recommendations.push({ title: "Başarıyı görünür kılın", body: `Ekip toplantısında ${praise}.` });
  }
  return recommendations;
}
