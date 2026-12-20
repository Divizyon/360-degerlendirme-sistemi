// Ekip düzeyinde öz farkı (saf). Kural results/self-gap.ts ile aynı: öz − akran ve mentorun ortalaması,
// eşik SELF_GAP_THRESHOLD. Bu ekranda dönem tür ağırlıkları okunmadığı için akran ve mentor eşit ağırlıklıdır.
import { calculateSelfGap, type SelfGap } from "@/features/results/self-gap";

import type { MentorTeamCell, MentorTeamView } from "./mentor-team-scores";

const EQUAL_WEIGHTS = [
  { typeId: "teammate", weight: 1 },
  { typeId: "mentor", weight: 1 },
] as const;

export function teamSelfGap(cells: { self: MentorTeamCell; teammate: MentorTeamCell; mentor: MentorTeamCell }): SelfGap | null {
  return calculateSelfGap({
    selfScore: cells.self.score,
    peerScore: cells.teammate.score,
    mentorScore: cells.mentor.score,
    typeWeights: EQUAL_WEIGHTS,
  });
}

/** Kör nokta / gizli güç etiketli yetkinlik sayıları; hiç fark hesaplanamıyorsa null. */
export function countSelfGapLabels(view: MentorTeamView): { blindSpot: number; hiddenStrength: number } | null {
  const gaps = view.competencies.map((competency) => teamSelfGap(competency)).filter((gap) => gap !== null);
  if (gaps.length === 0) return null;
  return {
    blindSpot: gaps.filter((gap) => gap.label === "blindSpot").length,
    hiddenStrength: gaps.filter((gap) => gap.label === "hiddenStrength").length,
  };
}
