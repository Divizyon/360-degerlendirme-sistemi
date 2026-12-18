// Mentorun ekip sonuçlarında üye satırları ve üye çekmecesi (prototip PAGES.mekip, memberDrawer).
// Saf: veritabanı ya da Next.js içe aktarmaz. Satırlar deg360.get_mentor_member_scores ve
// get_mentor_member_results'tan gelir (US 7.3.1, veri: 20261217201000_deg360_mentor_uye_karsilastirma).
//
// Anonimlik (AGENTS.md §6): akran yalnız 3+ değerlendiricide gösterilir. Veritabanı gizli akranda
// puanı zaten boş döndürür; burada da gizli satır puan taşımaz. Akran gizliyse genel puan ve öz farkı
// da gösterilmez (gizli akran puanı bunlardan çıkarılamasın; participantSelfGapLabel ile aynı kural).
import { MIN_ANONYMOUS_RATER_COUNT } from "@/features/results/result-rows";
import { calculateSelfGap, type SelfGap } from "@/features/results/self-gap";

/** get_mentor_member_scores satırı. evaluation_type boş = genel puan. */
export type MemberScoreRow = { evaluation_type: string | null; score: number | null; hidden: boolean };

/** get_mentor_member_results satırı (birleşik hücre; rater_id yok). */
export type MemberResultRow = {
  competency_id: string | null;
  rater_type: string;
  avg_score: number | null;
  rater_count: number | null;
  hidden_by_threshold: boolean;
};

export type MemberPeer =
  | { status: "scored"; score: number; raterCount: number | null }
  | { status: "hidden" }
  | { status: "none" };

export type MemberCompetency = {
  id: string;
  name: string;
  self: number | null;
  /** Akran gizliyse null (ekranda "—"). */
  teammate: number | null;
  mentor: number | null;
};

export type MentorMemberRow = {
  id: string;
  name: string;
  /** Genel dönem puanı; akran gizliyse ya da hesaplanmadıysa null. */
  overall: number | null;
  self: number | null;
  peer: MemberPeer;
  mentor: number | null;
  /** Öz − (akran ve mentorun eşit ağırlıklı ortalaması); akran gizliyse ya da hesaplanamıyorsa null. */
  selfGap: SelfGap | null;
  competencies: MemberCompetency[];
};

const EQUAL_WEIGHTS = [
  { typeId: "teammate", weight: 1 },
  { typeId: "mentor", weight: 1 },
] as const;

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Bir üyenin satırı. Akran hücrelerinden biri gizliyse ya da tür puanı gizliyse akran gizli sayılır. */
export function buildMemberRow(
  member: { id: string; name: string },
  scoreRows: readonly MemberScoreRow[],
  resultRows: readonly MemberResultRow[],
  competencyNames: ReadonlyMap<string, string>,
): MentorMemberRow {
  const typeScore = (type: string | null) => scoreRows.find((row) => row.evaluation_type === type);
  const peerRow = typeScore("teammate");
  const peerHidden =
    scoreRows.some((row) => row.hidden && (row.evaluation_type === "teammate" || row.evaluation_type === null)) ||
    resultRows.some((row) => row.rater_type === "teammate" && row.hidden_by_threshold);

  const peerCounts = resultRows
    .filter((row) => row.rater_type === "teammate" && !row.hidden_by_threshold)
    .map((row) => row.rater_count)
    .filter((count): count is number => typeof count === "number");
  const raterCount = peerCounts.length > 0 ? Math.max(...peerCounts) : null;
  const peerScore = finite(peerRow?.score);

  const peer: MemberPeer = peerHidden
    ? { status: "hidden" }
    : peerScore !== null && (raterCount === null || raterCount >= MIN_ANONYMOUS_RATER_COUNT)
      ? { status: "scored", score: peerScore, raterCount }
      : peerScore !== null
        ? { status: "hidden" }
        : { status: "none" };

  const self = finite(typeScore("self")?.score);
  const mentor = finite(typeScore("mentor")?.score);
  const overallRow = typeScore(null);
  const overall = peer.status === "hidden" || overallRow?.hidden ? null : finite(overallRow?.score);

  const selfGap =
    peer.status === "hidden"
      ? null
      : calculateSelfGap({
          selfScore: self,
          peerScore: peer.status === "scored" ? peer.score : null,
          mentorScore: mentor,
          typeWeights: EQUAL_WEIGHTS,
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
    const score = row.hidden_by_threshold ? null : finite(row.avg_score);
    if (row.rater_type === "self") entry.self = score;
    else if (row.rater_type === "mentor") entry.mentor = score;
    else if (row.rater_type === "teammate") entry.teammate = peer.status === "hidden" ? null : score;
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
