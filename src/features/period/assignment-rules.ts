// Rules for manually adding and removing assignments (US 1.3.3).
// Pure functions: no database access. Expected rule violations are returned
// as { ok: false, message } with a Turkish message, not thrown (ADR-0013).

import type { AssignmentRelation } from "./assignments";

export type AssignmentKey = {
  evaluatorId: string;
  evaluateeId: string;
  relation: AssignmentRelation;
};

// Period lifecycle (US 1.1.2 AC2). Values match deg360.periods.status.
// Rules below only allow changes in "draft" and "active"; every later status
// blocks changes.
// TODO: confirm the database values of "closed", "approved" and "published"
// with the period table owner (Efe); only "draft" and "active" are confirmed.
export const PERIOD_STATUSES = [
  "draft",
  "active",
  "closed",
  "approved",
  "published",
] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

export type AssignmentChange = "add" | "remove";

export type RuleResult = { ok: true } | { ok: false; message: string };

const OK: RuleResult = { ok: true };

export const ASSIGNMENT_RULE_MESSAGES = {
  selfOnlyAsSelf: "Bir kişi kendine yalnızca öz değerlendirme ilişkisiyle atanabilir.",
  selfRequiresSamePerson:
    "Öz değerlendirmede değerlendiren ve değerlendirilen aynı kişi olmalıdır.",
  duplicate: "Bu değerlendiren, değerlendirilen ve ilişki için zaten bir atama var.",
  addNotAllowed: "Atama yalnızca taslak dönemde eklenebilir.",
  removeNotAllowed: "Atama yalnızca taslak veya açık dönemde kaldırılabilir.",
} as const;

// Which changes each status allows. Missing status = nothing allowed.
const ALLOWED_CHANGES: Partial<Record<PeriodStatus, readonly AssignmentChange[]>> = {
  draft: ["add", "remove"],
  active: ["remove"],
};

/** Draft: add and remove. Active: remove only. Closed and later: nothing. */
export function checkPeriodAllowsChange(
  status: PeriodStatus,
  change: AssignmentChange,
): RuleResult {
  if (ALLOWED_CHANGES[status]?.includes(change)) return OK;
  return {
    ok: false,
    message:
      change === "add"
        ? ASSIGNMENT_RULE_MESSAGES.addNotAllowed
        : ASSIGNMENT_RULE_MESSAGES.removeNotAllowed,
  };
}

/** A person can be assigned to themself only with "self", and "self" only to themself. */
export function checkSelfRelation(candidate: AssignmentKey): RuleResult {
  const samePerson = candidate.evaluatorId === candidate.evaluateeId;
  if (samePerson && candidate.relation !== "self") {
    return { ok: false, message: ASSIGNMENT_RULE_MESSAGES.selfOnlyAsSelf };
  }
  if (!samePerson && candidate.relation === "self") {
    return { ok: false, message: ASSIGNMENT_RULE_MESSAGES.selfRequiresSamePerson };
  }
  return OK;
}

/** The same (evaluator, evaluatee, relation) cannot be added twice. */
export function checkNotDuplicate(
  existing: readonly AssignmentKey[],
  candidate: AssignmentKey,
): RuleResult {
  const duplicate = existing.some(
    (a) =>
      a.evaluatorId === candidate.evaluatorId &&
      a.evaluateeId === candidate.evaluateeId &&
      a.relation === candidate.relation,
  );
  return duplicate ? { ok: false, message: ASSIGNMENT_RULE_MESSAGES.duplicate } : OK;
}

/** All rules for adding one assignment, in order: period status, self, duplicate. */
export function checkAddAssignment(input: {
  status: PeriodStatus;
  existing: readonly AssignmentKey[];
  candidate: AssignmentKey;
}): RuleResult {
  for (const result of [
    checkPeriodAllowsChange(input.status, "add"),
    checkSelfRelation(input.candidate),
    checkNotDuplicate(input.existing, input.candidate),
  ]) {
    if (!result.ok) return result;
  }
  return OK;
}

/** Rules for removing one assignment. */
export function checkRemoveAssignment(input: { status: PeriodStatus }): RuleResult {
  return checkPeriodAllowsChange(input.status, "remove");
}
