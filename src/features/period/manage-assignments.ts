// Manual assignment management: adding (draft only) and removing (draft or
// active) individual assignments (US 1.3.3, T1.3.3-01).
// Pure business rules only: everything touching Supabase comes through `deps`.

import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import type { RaterType } from "@/lib/rater-types";
import {
  derivePeriodDisplayStatus,
  type DbPeriodStatus,
  type DbResultStatus,
} from "@/lib/status-labels";
import type { Database } from "@/types/database";

import {
  ASSIGNMENT_RULE_MESSAGES,
  checkAddAssignment,
  checkRemoveAssignment,
  type AssignmentKey,
} from "./assignment-rules";
import type { AssignmentRelation } from "./assignments";
import type { PeriodAuthorization } from "./period-access";
import { ASSIGNMENT_MESSAGES } from "./period-messages";
import {
  addManualAssignmentSchema,
  assignmentIdSchema,
  periodIdSchema,
} from "./schemas";

export type DbAssignmentStatus = Database["deg360"]["Enums"]["assignment_status"];

const RATER_TYPE_TO_RELATION: Record<RaterType, AssignmentRelation> = {
  self: "self",
  teammate: "peer",
  mentor: "mentor_to_member",
  member_to_mentor: "member_to_mentor",
  program_team: "directorate_to_member",
  member_to_program_team: "member_to_directorate",
};

export function raterTypeToAssignmentRelation(
  raterType: RaterType,
): AssignmentRelation {
  return RATER_TYPE_TO_RELATION[raterType];
}

export type PeriodForAssignmentChange = {
  id: string;
  status: DbPeriodStatus;
  resultStatus: DbResultStatus;
  teamId: number | null;
};

export type ActiveAssignmentKeyRow = {
  raterId: string | null;
  rateeId: string;
  raterType: RaterType;
  removedAt: string | null;
};

export type ManualAssignmentInsertRow = {
  rater_id: string;
  ratee_id: string;
  rater_type: RaterType;
  rater_team_id: number | null;
  ratee_team_id: number | null;
  is_manual: true;
};

export interface AddManualAssignmentDeps {
  /** Checks session and `program_ekibi` role (`requireRole(["program_ekibi"])`). */
  authorize(): Promise<PeriodAuthorization>;
  getPeriod(periodId: string): Promise<PeriodForAssignmentChange | null>;
  /** Lists active (`removed_at IS NULL`) assignments of the period for duplicate checks. */
  listActiveAssignments(periodId: string): Promise<readonly ActiveAssignmentKeyRow[]>;
  /** Calls `deg360.insert_assignments(p_period_id, [row])` and returns inserted count. */
  insertManualAssignment(
    periodId: string,
    row: ManualAssignmentInsertRow,
  ): Promise<number>;
  logError?(error: unknown): void;
}

export async function addManualAssignment(
  periodId: unknown,
  input: unknown,
  deps: AddManualAssignmentDeps,
): Promise<ActionResult<{ created: number }>> {
  try {
    // 1. Session and role check first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Validate period id and form input.
    const parsedPeriodId = periodIdSchema.safeParse(periodId);
    if (!parsedPeriodId.success) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }

    const parsedInput = addManualAssignmentSchema.safeParse(input);
    if (!parsedInput.success) {
      return {
        ok: false,
        message: ASSIGNMENT_MESSAGES.invalidAddForm,
        fieldErrors: z.flattenError(parsedInput.error).fieldErrors,
      };
    }

    // 3. Load period and derive lifecycle status.
    const period = await deps.getPeriod(parsedPeriodId.data);
    if (!period) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }
    const displayStatus = derivePeriodDisplayStatus(
      period.status,
      period.resultStatus,
    );

    // 4. Load active assignments and check AC1–AC3, AC5–AC6 rules.
    const rawExisting = await deps.listActiveAssignments(period.id);
    const existing: AssignmentKey[] = rawExisting
      .filter((row) => row.removedAt === null && row.raterId !== null)
      .map((row) => ({
        evaluatorId: row.raterId as string,
        evaluateeId: row.rateeId,
        relation: raterTypeToAssignmentRelation(row.raterType),
      }));

    const candidate: AssignmentKey = {
      evaluatorId: parsedInput.data.raterId,
      evaluateeId: parsedInput.data.rateeId,
      relation: raterTypeToAssignmentRelation(parsedInput.data.raterType),
    };

    const rule = checkAddAssignment({
      status: displayStatus,
      existing,
      candidate,
    });
    if (!rule.ok) {
      return { ok: false, message: rule.message };
    }

    // 5. Persist via deg360.insert_assignments RPC (skips race duplicates).
    const created = await deps.insertManualAssignment(period.id, {
      rater_id: parsedInput.data.raterId,
      ratee_id: parsedInput.data.rateeId,
      rater_type: parsedInput.data.raterType,
      rater_team_id: period.teamId,
      ratee_team_id: period.teamId,
      is_manual: true,
    });

    if (created === 0) {
      return { ok: false, message: ASSIGNMENT_RULE_MESSAGES.duplicate };
    }

    return { ok: true, data: { created } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ASSIGNMENT_MESSAGES.addFailed };
  }
}

export type AssignmentForRemoval = {
  id: string;
  periodId: string;
  raterId: string | null;
  rateeId: string;
  raterType: RaterType;
  status: DbAssignmentStatus;
  removedAt: string | null;
};

export type RemovalAuditEntry = {
  actorId: string;
  periodId: string;
  assignmentId: string;
  oldValue: {
    rater_id: string | null;
    ratee_id: string;
    rater_type: RaterType;
    status: DbAssignmentStatus;
  };
};

export interface RemoveAssignmentDeps {
  /** Checks session and `program_ekibi` role (`requireRole(["program_ekibi"])`). */
  authorize(): Promise<PeriodAuthorization>;
  getPeriod(periodId: string): Promise<PeriodForAssignmentChange | null>;
  getAssignment(
    periodId: string,
    assignmentId: string,
  ): Promise<AssignmentForRemoval | null>;
  /**
   * Soft-removes the assignment (`removed_at`, `removed_by`) when still active.
   * Draft responses are intentionally preserved: removed assignments are
   * excluded from all reads and score calculations.
   */
  softRemoveAssignment(
    periodId: string,
    assignmentId: string,
    removedBy: string,
    removedAtIso: string,
  ): Promise<boolean>;
  /** Writes an `audit_log` row (`action: "remove"`, `entity: "assignments"`) for active-period removals. */
  logRemovalAudit(entry: RemovalAuditEntry): Promise<void>;
  now(): Date;
  logError?(error: unknown): void;
}

export async function removeAssignment(
  periodId: unknown,
  assignmentId: unknown,
  deps: RemoveAssignmentDeps,
): Promise<ActionResult> {
  try {
    // 1. Session and role check first (ADR-0005, ADR-0013).
    const auth = await deps.authorize();
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Validate ids.
    const parsedPeriodId = periodIdSchema.safeParse(periodId);
    if (!parsedPeriodId.success) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }
    const parsedAssignmentId = assignmentIdSchema.safeParse(assignmentId);
    if (!parsedAssignmentId.success) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.assignmentNotFound };
    }

    // 3. Load period and check AC4–AC6 status rules.
    const period = await deps.getPeriod(parsedPeriodId.data);
    if (!period) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.periodNotFound };
    }
    const displayStatus = derivePeriodDisplayStatus(
      period.status,
      period.resultStatus,
    );
    const rule = checkRemoveAssignment({ status: displayStatus });
    if (!rule.ok) {
      return { ok: false, message: rule.message };
    }

    // 4. Load target assignment and verify it is still active.
    const assignment = await deps.getAssignment(
      period.id,
      parsedAssignmentId.data,
    );
    if (
      !assignment ||
      assignment.periodId !== period.id ||
      assignment.removedAt !== null
    ) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.assignmentNotFound };
    }

    // 5. Soft-remove assignment via normal server client (draft responses are kept).
    const removed = await deps.softRemoveAssignment(
      period.id,
      assignment.id,
      auth.userId,
      deps.now().toISOString(),
    );
    if (!removed) {
      return { ok: false, message: ASSIGNMENT_MESSAGES.assignmentNotFound };
    }

    // 6. Audit active-period removals (`action: "remove"`, `entity: "assignments"`).
    if (displayStatus === "active") {
      await deps.logRemovalAudit({
        actorId: auth.userId,
        periodId: period.id,
        assignmentId: assignment.id,
        oldValue: {
          rater_id: assignment.raterId,
          ratee_id: assignment.rateeId,
          rater_type: assignment.raterType,
          status: assignment.status,
        },
      });
    }

    return { ok: true, data: undefined };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ASSIGNMENT_MESSAGES.removeFailed };
  }
}
