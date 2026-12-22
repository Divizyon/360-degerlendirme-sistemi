// Mentorun ekip sonuçlarında üye satırları ve üye çekmecesi (prototip PAGES.mekip, memberDrawer).
// Saf: veritabanı ya da Next.js içe aktarmaz. Satırlar deg360.get_mentor_member_scores ve
// get_mentor_member_results'tan gelir (US 7.3.1, veri: 20261217201000_deg360_mentor_uye_karsilastirma).
//
// Değerlendirici sayısı şartı yoktur (PO, 22 Aralık 2026): akran puanı kaç kişi değerlendirmiş
// olursa olsun gösterilir; değerlendiricinin kimliği bu satırlarda zaten yoktur. Veritabanı bir
// puanı yine de boş döndürürse hücre "—" olur.
import { calculateSelfGap, type SelfGap } from "@/features/results/self-gap";
import {
  buildWeightBreakdown,
  type BreakdownTypeScore,
  type BreakdownWeight,
  type WeightBreakdown,
} from "@/features/results/weight-breakdown-rows";

/** get_mentor_member_scores satırı. evaluation_type boş = genel puan. */
export type MemberScoreRow = { evaluation_type: string | null; score: number | null; hidden: boolean };

/** get_mentor_member_results satırı (birleşik hücre; rater_id yok). */
export type MemberResultRow = {
  competency_id: string | null;
  rater_type: string;
  avg_score: number | null;
  rater_count: number | null;
};

export type MemberPeer =
  | { status: "scored"; score: number; raterCount: number | null }
  | { status: "none" };

export type MemberCompetency = {
  id: string;
  name: string;
  self: number | null;
  /** Akran puanı yoksa null (ekranda "—"). */
  teammate: number | null;
  mentor: number | null;
};

export type MentorMemberRow = {
  id: string;
  name: string;
  /** Genel dönem puanı; hesaplanmadıysa null. */
  overall: number | null;
  self: number | null;
  peer: MemberPeer;
  mentor: number | null;
  /**
   * Öz − (akran ve mentorun dönem ağırlıklı ortalaması; ağırlıklar okunamazsa eşit ağırlık);
   * hesaplanamıyorsa null.
   */
  selfGap: SelfGap | null;
  competencies: MemberCompetency[];
  /** REV23: genel puanı oluşturan türler; dönem ağırlıkları okunamadıysa null. */
  weightBreakdown?: WeightBreakdown | null;
};

/** Dönem ağırlıkları okunamazsa öz farkı için yedek (REV23 öncesi davranış). */
const EQUAL_WEIGHTS = [
  { typeId: "teammate", weight: 1 },
  { typeId: "mentor", weight: 1 },
] as const;

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Bir üyenin satırı. Değerlendirici sayısına göre hiçbir puan gizlenmez. */
export function buildMemberRow(
  member: { id: string; name: string },
  scoreRows: readonly MemberScoreRow[],
  resultRows: readonly MemberResultRow[],
  competencyNames: ReadonlyMap<string, string>,
  /** deg360.get_mentor_period_weights: yalnız ağırlığı olan türler; okunamadıysa null. */
  periodWeights: readonly BreakdownWeight[] | null = null,
): MentorMemberRow {
  const typeScore = (type: string | null) => scoreRows.find((row) => row.evaluation_type === type);
  const peerCounts = resultRows
    .filter((row) => row.rater_type === "teammate")
    .map((row) => row.rater_count)
    .filter((count): count is number => typeof count === "number");
  const raterCount = peerCounts.length > 0 ? Math.max(...peerCounts) : null;
  const peerScore = finite(typeScore("teammate")?.score);
  const peer: MemberPeer = peerScore !== null ? { status: "scored", score: peerScore, raterCount } : { status: "none" };

  const self = finite(typeScore("self")?.score);
  const mentor = finite(typeScore("mentor")?.score);
  const overall = finite(typeScore(null)?.score);

  const selfGap = calculateSelfGap({
    selfScore: self,
    peerScore: peer.status === "scored" ? peer.score : null,
    mentorScore: mentor,
    typeWeights: periodWeights && periodWeights.length > 0 ? periodWeights : EQUAL_WEIGHTS,
  });

  // Puanı olan tür dökümde puanıyla görünür; veritabanı puanı boş ve gizli döndürdüyse "hidden".
  const typeScores: BreakdownTypeScore[] = scoreRows.flatMap((row): BreakdownTypeScore[] => {
    const type = row.evaluation_type;
    if (type === null) return [];
    const score = finite(row.score);
    if (score !== null) return [{ type, status: "scored", score }];
    return row.hidden ? [{ type, status: "hidden" }] : [];
  });

  const byCompetency = new Map<string, MemberCompetency>();
  for (const row of resultRows) {
    if (!row.competency_id) continue;
    const entry = byCompetency.get(row.competency_id) ?? {
      id: row.competency_id,
      name: competencyNames.get(row.competency_id) ?? "Yetkinlik",
      self: null,
      teammate: null,
      mentor: null,
    };
    const score = finite(row.avg_score);
    if (row.rater_type === "self") entry.self = score;
    else if (row.rater_type === "mentor") entry.mentor = score;
    else if (row.rater_type === "teammate") entry.teammate = score;
    byCompetency.set(row.competency_id, entry);
  }

  return {
    id: member.id,
    name: member.name,
    overall,
    self,
    peer,
    mentor,
    selfGap,
    competencies: [...byCompetency.values()].sort((a, b) => a.name.localeCompare(b.name, "tr")),
    weightBreakdown: buildWeightBreakdown(typeScores, periodWeights),
  };
}

/** Kör nokta / gizli güç etiketli üye sayıları (prototip KPI'ları); hiç fark yoksa null. */
export function countMemberGapLabels(
  rows: readonly MentorMemberRow[],
): { blindSpot: number; hiddenStrength: number } | null {
  const gaps = rows.map((row) => row.selfGap).filter((gap): gap is SelfGap => gap !== null);
  if (gaps.length === 0) return null;
  return {
    blindSpot: gaps.filter((gap) => gap.label === "blindSpot").length,
    hiddenStrength: gaps.filter((gap) => gap.label === "hiddenStrength").length,
  };
}
