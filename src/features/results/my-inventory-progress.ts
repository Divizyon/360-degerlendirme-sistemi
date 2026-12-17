// US 7.2.1 + US 9.2.1 (T9.2.1-01) – the participant's own inventory progress:
// section scores of the baseline and end inventory, their difference and the
// answer changes of unscored questions. Pure: no React or database imports.
// The numbers come from the database (get_inventory_section_progress,
// get_inventory_answer_changes; F7.2 rules), they are not worked out again here.
// The mentor screen's pure rules (US 9.2.2) are reused, not copied.

import { z } from "zod";

import {
  buildAnswerChanges,
  buildTeamProgress,
  gapDirection,
  groupKeyOf,
  listGroups,
  roundOne,
  type AnswerChange,
  type MemberProgress,
  type MemberSectionCell,
  type MemberStatus,
} from "@/features/mentor-inventory-progress/inventory-progress";
import {
  answerChangeRowsSchema,
  type SectionProgressRow,
} from "@/features/mentor-inventory-progress/schemas";

/**
 * get_inventory_answer_changes rows with `team_id` too: the function returns it
 * (inventory_progress.sql), the mentor schema only leaves it out. Used to keep
 * the answers to the selected iteration × team group, like the section rows.
 */
export const myAnswerChangeRowsSchema = z.array(
  answerChangeRowsSchema.element.extend({ team_id: z.number().nullable() }),
);
export type MyAnswerChangeRow = z.infer<typeof myAnswerChangeRowsSchema>[number];

export const MY_INVENTORY_MESSAGES = {
  noResults: "Sonucu yayımlanmış bir başlangıç veya bitiş envanteriniz henüz yok.",
  scoreNote:
    "Envanter puanları genel sprint puanınızdan ayrıdır ve ona eklenmez. Puanlar 1–5 ölçeğindedir; fark, bitiş puanı eksi başlangıç puanıdır ve yalnızca iki envanterde de cevaplanan puanlı sorulardan hesaplanır.",
} as const;

/** Why no difference could be worked out (AC4: no difference, no zero). */
export const MY_INVENTORY_STATUS_NOTES: Record<Exclude<MemberStatus, "compared">, string> = {
  no_end: "Bitiş envanteri sonucunuz yok; fark hesaplanamadı.",
  no_baseline: "Başlangıç envanteri sonucunuz yok; fark hesaplanamadı.",
  not_comparable: "İki envanterde de cevapladığınız puanlı soru yok; fark hesaplanamadı.",
};

/** One iteration × team pair the participant has an inventory result in. */
export type MyInventoryGroup = {
  key: string;
  iterationId: number;
  teamId: number | null;
  label: string;
};

export type MyInventoryHighlights = {
  /** Section(s) with the largest increase; only when that difference is above 0. Ties: all. */
  mostImproved: MemberSectionCell[];
  /** Section(s) with the largest decrease; only when that difference is below 0. Ties: all. */
  mostDeclined: MemberSectionCell[];
};

export type MyInventoryProgress = {
  group: MyInventoryGroup;
  status: MemberStatus;
  /** Every section of the group, in section order. */
  sections: MemberSectionCell[];
  highlights: MyInventoryHighlights;
  answers: AnswerChange[];
};

export type MyInventoryPageData = {
  groups: MyInventoryGroup[];
  /** Null when there is no published inventory result. */
  progress: MyInventoryProgress | null;
};

/**
 * The iteration × team groups of the participant's rows, newest iteration
 * first, with a label. `names` gives iteration and team names by id; a missing
 * name falls back to "İterasyon" (and no team).
 */
export function listMyInventoryGroups(
  rows: readonly SectionProgressRow[],
  names: { iterations: ReadonlyMap<number, string>; teams: ReadonlyMap<number, string> },
): MyInventoryGroup[] {
  const groups = listGroups(rows);
  const manyTeams = new Set(groups.map((group) => group.teamId)).size > 1;
  return groups.map((group) => {
    const iterationName = names.iterations.get(group.iterationId) ?? "İterasyon";
    const teamName = group.teamId === null ? null : (names.teams.get(group.teamId) ?? null);
    return {
      ...group,
      label: manyTeams && teamName ? `${iterationName} · ${teamName}` : iterationName,
    };
  });
}

/** The group from the URL, or the newest one (the list is newest first). */
export function selectMyInventoryGroup(
  groups: readonly MyInventoryGroup[],
  param: unknown,
): MyInventoryGroup | null {
  const key = Array.isArray(param) ? param[0] : param;
  return groups.find((group) => group.key === key) ?? groups[0] ?? null;
}

/**
 * Largest increase and largest decrease (US 9.2.1 AC3). Compared on the one
 * decimal value shown; a section counts as improved only above 0 and as
 * declined only below 0 (Kararlar 5), so a 0,0 section is in neither.
 */
export function myInventoryHighlights(sections: readonly MemberSectionCell[]): MyInventoryHighlights {
  const withGap = sections.filter((cell) => cell.gap !== null);
  if (withGap.length === 0) return { mostImproved: [], mostDeclined: [] };
  const values = withGap.map((cell) => roundOne(cell.gap ?? 0));
  const max = Math.max(...values);
  const min = Math.min(...values);
  return {
    mostImproved: max > 0 ? withGap.filter((cell) => roundOne(cell.gap ?? 0) === max) : [],
    mostDeclined: min < 0 ? withGap.filter((cell) => roundOne(cell.gap ?? 0) === min) : [],
  };
}

/** Kararlar 5: above 0 an increase, below 0 a decrease, 0 unchanged (on the shown value). */
export const INVENTORY_CHANGE_LABELS = { up: "Artış", down: "Azalış", same: "Değişmedi" } as const;

/** "Artış" / "Azalış" / "Değişmedi" for a difference, from the one decimal value shown. */
export function inventoryChangeLabel(gap: number): string {
  return INVENTORY_CHANGE_LABELS[gapDirection(gap)];
}

/**
 * The participant's progress in one group: their section cells and status
 * (buildTeamProgress with only their rows) and the answer changes of the same
 * iteration × team (groupKeyOf, so a null team matches a null team). Rows of
 * other participants are ignored (AC1: own results only).
 */
export function buildMyInventoryProgress(
  participantId: string,
  group: MyInventoryGroup,
  sectionRows: readonly SectionProgressRow[],
  answerRows: readonly MyAnswerChangeRow[],
): MyInventoryProgress | null {
  const rows = sectionRows.filter(
    (row) =>
      row.participant_id === participantId &&
      groupKeyOf(row.iteration_id, row.team_id) === group.key,
  );
  const member: MemberProgress | undefined = buildTeamProgress(rows, new Map()).members[0];
  if (!member) return null;
  return {
    group,
    status: member.status,
    sections: member.sections,
    highlights: myInventoryHighlights(member.sections),
    answers: buildAnswerChanges(
      answerRows.filter(
        (row) =>
          row.participant_id === participantId &&
          groupKeyOf(row.iteration_id, row.team_id) === group.key,
      ),
    ),
  };
}
