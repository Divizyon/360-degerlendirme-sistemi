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
// - Akran sayısı şartı yoktur: katılımcı da etiketi akran sayısından bağımsız görür
//   (en az 3 akran şartı kaldırıldı, PO, 22 Aralık 2026).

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
 * Katılımcının göreceği etiket (AC4). Katılımcıya fark değeri değil, yalnızca etiket gösterilir.
 */
export function participantSelfGapLabel(input: SelfGapInput): SelfGapLabel | null {
  const status = participantSelfGapStatus(input);
  return status === "aligned" ? null : status;
}

/** Ekranda "Uyumlu": fark hesaplandı ama eşiğin altında. */
export const SELF_GAP_ALIGNED_LABEL = "Uyumlu";

/**
 * participantSelfGapLabel ile aynı kural; fark hesaplanıp eşiğin altında kaldığında "aligned" döner.
 * null hesaplanamayan durumdur (öz puan ya da geçerli dış puan yok). Akran puanı yoksa da
 * etiket yok; yalnız mentor puanıyla etiket gösterilmez (Taha, 22 Aralık 2026).
 */
export function participantSelfGapStatus(input: SelfGapInput): SelfGapLabel | "aligned" | null {
  if (!Number.isFinite(input.peerScore)) return null;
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
