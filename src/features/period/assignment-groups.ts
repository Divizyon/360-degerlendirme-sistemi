// Efe (23 Ara): the "Atamalar" tab of a period, grouped. Öz and Akran stand alone; the two-way
// relations come as pairs (Mentor ↔ Üye, Program ekibi ↔ Üye). Pure: built from countByRelation.
import type { RaterType } from "@/lib/rater-types";

import type { RelationProgress } from "./period-detail";

export type AssignmentGroupKey = "self" | "teammate" | "mentor" | "program_team";

export type AssignmentGroup = {
  key: AssignmentGroupKey;
  label: string;
  assigned: number;
  completed: number;
  /** Whole percent of the period's assignments; 0 without any. */
  share: number;
  /** Whole percent completed. */
  percent: number;
  /** The directions of a pair, in order ("Mentor → Üye 14", "Üye → Mentor 14"); one item for Öz / Akran. */
  directions: { raterType: RaterType; label: string; assigned: number }[];
};

const GROUPS: readonly { key: AssignmentGroupKey; label: string; raterTypes: readonly RaterType[] }[] = [
  { key: "self", label: "Öz", raterTypes: ["self"] },
  { key: "teammate", label: "Akran", raterTypes: ["teammate"] },
  { key: "mentor", label: "Mentor ↔ Üye", raterTypes: ["mentor", "member_to_mentor"] },
  { key: "program_team", label: "Program ekibi ↔ Üye", raterTypes: ["program_team", "member_to_program_team"] },
];

const percentOf = (part: number, whole: number) => (whole <= 0 ? 0 : Math.round((part / whole) * 100));

/** Groups with at least one assignment, in the order above. */
export function assignmentGroups(relations: readonly RelationProgress[]): AssignmentGroup[] {
  const total = relations.reduce((sum, row) => sum + row.assigned, 0);
  return GROUPS.flatMap((group) => {
    const rows = group.raterTypes.flatMap((raterType) => relations.filter((row) => row.raterType === raterType));
    const assigned = rows.reduce((sum, row) => sum + row.assigned, 0);
    if (assigned === 0) return [];
    const completed = rows.reduce((sum, row) => sum + row.completed, 0);
    return [
      {
        key: group.key,
        label: group.label,
        assigned,
        completed,
        share: percentOf(assigned, total),
        percent: percentOf(completed, assigned),
        directions: rows.map((row) => ({ raterType: row.raterType, label: row.label, assigned: row.assigned })),
      },
    ];
  });
}
