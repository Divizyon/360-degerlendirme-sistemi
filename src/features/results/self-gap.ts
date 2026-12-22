// Öz değerlendirme farkı ve "Kör nokta" / "Gizli güç" etiketi (US 3.1.3, T3.1.3-1).
// Saf fonksiyonlar: veritabanına bağlanmaz, yalnızca sunucuda çağrılır.
//
// Kural (PO, 10 Aralık 2026):
// - Karşılaştırma puanı = akran ortalaması ile mentor puanının, program ekibinin genel dönem puanı
//   için belirlediği tür ağırlıklarıyla (period_type_weights) ağırlıklı ortalaması (AC1).
//   Program yürütücüsü karşılaştırmaya girmez.
// - Bir tür eksikse (puanı yok ya da ağırlık listesinde yok) hesap kalan türün ağırlığıyla yapılır.
//   Geçerli dış puan yoksa fark hesaplanmaz, etiket gösterilmez.
// - Fark = öz puan − karşılaştırma puanı. +1,0 ve üstü "Kör nokta", −1,0 ve altı "Gizli güç" (AC2).
// - Program ekibi farkı akran sayısından bağımsız görür. Katılımcıya, akranı 3 kişiden az
//   değerlendirdiyse etiket gösterilmez; mentorla ayrıca hesaplanmaz (AC3, PO, 10 Aralık 2026).

import { MIN_ANONYMOUS_RATER_COUNT } from "./result-rows";

export type SelfGapLabel = "blindSpot" | "hiddenStrength";

export const SELF_GAP_LABELS: Record<SelfGapLabel, string> = {
  blindSpot: "Kör nokta",
  hiddenStrength: "Gizli güç",
};

/** Etiket için gereken en küçük fark (1–5 ölçeğinde puan). */
export const SELF_GAP_THRESHOLD = 1;

/** Karşılaştırmaya giren türler; değerleri deg360.evaluation_type ile aynı. */
const COMPARED_TYPES = ["teammate", "mentor"] as const;

export type SelfGapInput = {
  selfScore: number | null;
  /** Akranların birleşik ortalaması; değerlendirme yoksa null. */
  peerScore: number | null;
  /** Mentorların birleşik puanı; değerlendirme yoksa null. */
  mentorScore: number | null;
  /** Dönemin tür ağırlıkları (yüzde); deg360.period_type_weights. */
  typeWeights: readonly { typeId: string; weight: number }[];
};

export type SelfGap = {
  /** Öz puan − karşılaştırma puanı; iki ondalığa yuvarlanmış. */
  gap: number;
  comparisonScore: number;
  label: SelfGapLabel | null;
};

function roundTwoDecimals(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function weightOf(typeWeights: SelfGapInput["typeWeights"], typeId: string): number {
  const weight = typeWeights.find((w) => w.typeId === typeId)?.weight;
  return weight !== undefined && Number.isFinite(weight) && weight > 0 ? weight : 0;
}

/**
 * Farkı ve etiketi hesaplar (AC1, AC2). Hesaplanamıyorsa null döner:
 * öz puan yoksa ya da puanı ve ağırlığı olan bir dış tür (akran, mentor) yoksa.
 * Fark iki ondalığa yuvarlanıp eşikle karşılaştırılır; böylece 4,33 − 3,33 gibi
 * kayan nokta sonuçları eşiği kaçırmaz.
 */
export function calculateSelfGap(input: SelfGapInput): SelfGap | null {
  if (input.selfScore === null) return null;

  const scores: Record<(typeof COMPARED_TYPES)[number], number | null> = {
    teammate: input.peerScore,
    mentor: input.mentorScore,
  };

  let weightedSum = 0;
  let totalWeight = 0;
  for (const typeId of COMPARED_TYPES) {
    const score = scores[typeId];
    const weight = weightOf(input.typeWeights, typeId);
    if (score === null || weight === 0) continue;
    weightedSum += score * weight;
    totalWeight += weight;
  }
  if (totalWeight === 0) return null;

  const comparisonScore = weightedSum / totalWeight;
  const gap = roundTwoDecimals(input.selfScore - comparisonScore);
  const label: SelfGapLabel | null =
    gap >= SELF_GAP_THRESHOLD ? "blindSpot" : gap <= -SELF_GAP_THRESHOLD ? "hiddenStrength" : null;

  return { gap, comparisonScore, label };
}

/**
 * Katılımcının göreceği etiket (AC3, AC4). Akranı 3 kişiden az değerlendirdiyse etiket yok;
 * mentorla ayrıca hesaplanmaz, böylece gizlenen akran puanı etiketten çıkarılamaz.
 * Katılımcıya fark değeri değil, yalnızca etiket gösterilir.
 */
export function participantSelfGapLabel(
  input: SelfGapInput & { peerRaterCount: number; peerHidden: boolean },
): SelfGapLabel | null {
  const status = participantSelfGapStatus(input);
  return status === "aligned" ? null : status;
}

/** Ekranda "Uyumlu": fark hesaplandı ama eşiğin altında. */
export const SELF_GAP_ALIGNED_LABEL = "Uyumlu";

/**
 * participantSelfGapLabel ile aynı kural; fark hesaplanıp eşiğin altında kaldığında "aligned" döner.
 * null yalnız hesaplanamayan durumdur (akran < 3, akran gizli ya da geçerli dış puan yok).
 */
export function participantSelfGapStatus(
  input: SelfGapInput & { peerRaterCount: number; peerHidden: boolean },
): SelfGapLabel | "aligned" | null {
  if (input.peerHidden || input.peerRaterCount < MIN_ANONYMOUS_RATER_COUNT) return null;
  const gap = calculateSelfGap(input);
  if (gap === null) return null;
  return gap.label ?? "aligned";
}

/** Farkı işaretiyle, bir ondalıkla gösterir: 1.24 → "+1,2", -0.5 → "−0,5". */
export function formatSelfGap(gap: number): string {
  const rounded = Math.round((Math.abs(gap) + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0,0";
  return `${gap > 0 ? "+" : "−"}${rounded.toFixed(1).replace(".", ",")}`;
}
