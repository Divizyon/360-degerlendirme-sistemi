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
  program_team: "Program ekibi → Üye",
  member_to_program_team: "Üye → Program ekibi",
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

// Prototype relations (local database only, not in the shared schema yet).
// Assignments of these types exist for display and counting only: they have no
// questions and no form. RATER_TYPES above stays the six relations that drive
// questions, forms and assignment generation; code reading assignments from the
// database must accept (or skip) these values instead of failing.

export const PROTOTYPE_RATER_TYPES = [
  "progress_survey",
  "lead",
  "member_to_lead",
  "technical_lead",
  "member_to_technical_lead",
] as const;

export type PrototypeRaterType = (typeof PROTOTYPE_RATER_TYPES)[number];

/** Every value of `deg360.rater_type`: the six relations plus the prototype ones. */
export const ALL_RATER_TYPES = [...RATER_TYPES, ...PROTOTYPE_RATER_TYPES] as const;

export type AllRaterType = (typeof ALL_RATER_TYPES)[number];

export function isPrototypeRaterType(value: string): value is PrototypeRaterType {
  return (PROTOTYPE_RATER_TYPES as readonly string[]).includes(value);
}

/** True for any value the database can hold in `rater_type`. */
export function isAnyRaterType(value: string): value is AllRaterType {
  return (ALL_RATER_TYPES as readonly string[]).includes(value);
}

/** Turkish labels of every `rater_type` value. */
export const ALL_RATER_TYPE_LABELS: Record<AllRaterType, string> = {
  ...RATER_TYPE_LABELS,
  progress_survey: "İlerleme anketi",
  lead: "Lead → Üye",
  member_to_lead: "Üye → Lead",
  technical_lead: "Teknik liderlik → Üye",
  member_to_technical_lead: "Üye → Teknik liderlik",
};
