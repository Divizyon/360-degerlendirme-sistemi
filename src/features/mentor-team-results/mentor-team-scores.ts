// US 6.1.1 – the mentor's team results: turns get_mentor_team_scores rows into what the
// page shows. Pure: no database or Next.js imports, so it is unit tested with plain rows.
//
// Row kinds (plan v2 §6, deg360.get_mentor_team_scores):
//   (null, null)                 → team overall score (participant_count = scored count)
//   (null, self|teammate|mentor) → average per evaluation type
//   (id,   null)                 → competency score
//   (id,   self|teammate|mentor) → competency × relation cell
// - A missing row or a null score is shown as "no score" ({ score: null, participantCount: 0 }),
//   never as 0.
// - Other relations (e.g. program_team) are not part of this page and are ignored.
// - Competencies come from the rows (the database lists hidden ones too), sorted by
//   name in Turkish order; a competency without a name is shown as "Yetkinlik".

export type MentorTeamRaterType = "self" | "teammate" | "mentor";

export type MentorTeamScoreRow = {
  competency_id: string | null;
  rater_type: MentorTeamRaterType | null;
  score: number | null;
  participant_count: number;
};

export type MentorTeamCell = { score: number | null; participantCount: number };

export type MentorTeamCompetency = {
  id: string;
  name: string;
  score: MentorTeamCell;
  self: MentorTeamCell;
  teammate: MentorTeamCell;
  mentor: MentorTeamCell;
};

export type MentorTeamView = {
  overall: MentorTeamCell;
  byType: Record<MentorTeamRaterType, MentorTeamCell>;
  competencies: MentorTeamCompetency[];
};

/** Relations shown on the page, in display order. */
export const MENTOR_TEAM_RATER_TYPES: readonly MentorTeamRaterType[] = ["self", "teammate", "mentor"];

/** Shown when a competency id has no name in the competency list. */
export const UNNAMED_COMPETENCY = "Yetkinlik";

const EMPTY_CELL: MentorTeamCell = { score: null, participantCount: 0 };

function isMentorTeamRaterType(value: unknown): value is MentorTeamRaterType {
  return value === "self" || value === "teammate" || value === "mentor";
}

/** A row's cell; anything that is not a real score becomes "no score". */
function toCell(row: MentorTeamScoreRow | undefined): MentorTeamCell {
  if (!row || typeof row.score !== "number" || !Number.isFinite(row.score)) return { ...EMPTY_CELL };
  const count = Number.isFinite(row.participant_count) && row.participant_count > 0 ? row.participant_count : 0;
  return { score: row.score, participantCount: Math.trunc(count) };
}

/** Key for one (competency, relation) pair; "" stands for null. */
function keyOf(competencyId: string | null, raterType: MentorTeamRaterType | null): string {
  return `${competencyId ?? ""}|${raterType ?? ""}`;
}

const collator = new Intl.Collator("tr", { sensitivity: "base" });

export function buildMentorTeamView(
  rows: readonly MentorTeamScoreRow[],
  competencyNames: ReadonlyMap<string, string>,
): MentorTeamView {
  const byKey = new Map<string, MentorTeamScoreRow>();
  const competencyIds = new Set<string>();

  for (const row of rows) {
    // Unexpected relations (program_team, member_to_*) are not shown here.
    if (row.rater_type !== null && !isMentorTeamRaterType(row.rater_type)) continue;
    const key = keyOf(row.competency_id, row.rater_type);
    // The database returns one row per pair; if not, the first one is kept.
    if (!byKey.has(key)) byKey.set(key, row);
    if (row.competency_id) competencyIds.add(row.competency_id);
  }

  const cell = (competencyId: string | null, raterType: MentorTeamRaterType | null) =>
    toCell(byKey.get(keyOf(competencyId, raterType)));

  const competencies = [...competencyIds]
    .map((id): MentorTeamCompetency => ({
      id,
      name: competencyNames.get(id)?.trim() || UNNAMED_COMPETENCY,
      score: cell(id, null),
      self: cell(id, "self"),
      teammate: cell(id, "teammate"),
      mentor: cell(id, "mentor"),
    }))
    .sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    overall: cell(null, null),
    byType: {
      self: cell(null, "self"),
      teammate: cell(null, "teammate"),
      mentor: cell(null, "mentor"),
    },
    competencies,
  };
}
