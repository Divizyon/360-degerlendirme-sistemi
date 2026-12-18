// Evaluation relations (who evaluates whom), as stored in the database:
// deg360.rater_type, used by period_questions.rater_types (US 1.2.1 AC2) and
// assignments.rater_type. Anything written to the database uses these values.
//
// The kabul kriterleri call the directorate "program yürütücüsü" (AGENTS.md
// glossary); in the database that side is `program_team`.

export const RATER_TYPES = [
  "self",
  "teammate",
  "mentor",
  "member_to_mentor",
  "program_team",
  "member_to_program_team",
] as const;

export type RaterType = (typeof RATER_TYPES)[number];

/** Turkish labels, in the AC2 wording. */
export const RATER_TYPE_LABELS: Record<RaterType, string> = {
  self: "Öz",
  teammate: "Akran",
  mentor: "Mentor → Üye",
  member_to_mentor: "Üye → Mentor",
  program_team: "Program yürütücüsü → Üye",
  member_to_program_team: "Üye → Program yürütücüsü",
};

export function isRaterType(value: string): value is RaterType {
  return (RATER_TYPES as readonly string[]).includes(value);
}

/** Evaluation relations filled out by participants (excludes mentor and program team). */
export const PARTICIPANT_RATER_TYPES = [
  "self",
  "teammate",
  "member_to_mentor",
  "member_to_program_team",
] as const satisfies readonly RaterType[];

export type ParticipantRaterType = (typeof PARTICIPANT_RATER_TYPES)[number];

export function isParticipantRaterType(value: string): value is ParticipantRaterType {
  return (PARTICIPANT_RATER_TYPES as readonly string[]).includes(value);
}

/**
 * src/features/period/assignments.ts names the same relations differently.
 * Code that saves assignments must turn those names into database values
 * with this table; rater-types.test.ts checks that every name is covered.
 */
export const ASSIGNMENT_RELATION_TO_RATER_TYPE = {
  self: "self",
  peer: "teammate",
  mentor_to_member: "mentor",
  member_to_mentor: "member_to_mentor",
  directorate_to_member: "program_team",
  member_to_directorate: "member_to_program_team",
} as const satisfies Record<string, RaterType>;
