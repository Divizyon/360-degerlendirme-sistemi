// Wiring tests for evaluation form Server Actions on removed assignments (AC5).
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn<() => Promise<ServerClient>>(),
  getCurrentUser: vi.fn<
    () => Promise<
      | { status: "signed-out" }
      | { status: "no-role"; id: string }
      | { status: "ok"; user: { id: string; role: "katilimci" } }
    >
  >(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/auth/guard", () => ({
  getCurrentUser: mocks.getCurrentUser,
  requireRole: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import {
  saveEvaluationAnswerAction,
  submitEvaluationAction,
} from "./evaluation-actions";
import { EVALUATION_ACTION_MESSAGES } from "./evaluation-answer-save";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const RATEE_ID = "00000000-0000-4000-8000-000000000002";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const ASSIGNMENT_ID = "00000000-0000-4000-8000-000000000201";
const QUESTION_ID = "00000000-0000-4000-8000-000000000301";

function fakeRemovedAssignmentClient() {
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  const assignmentSelects: string[] = [];
  const assignmentEqs: [string, unknown][] = [];
  const tables: string[] = [];

  const client = {
    schema: (name: string) => {
      expect(name).toBe("deg360");
      return {
        rpc,
        from: (table: string) => {
          tables.push(table);
          if (table === "assignments") {
            return {
              select: (cols: string) => {
                assignmentSelects.push(cols);
                return {
                  eq: (col: string, val: unknown) => {
                    assignmentEqs.push([col, val]);
                    return {
                      maybeSingle: async () => ({
                        data: {
                          id: ASSIGNMENT_ID,
                          rater_id: USER_ID,
                          ratee_id: RATEE_ID,
                          rater_type: "teammate",
                          status: "draft",
                          period_id: PERIOD_ID,
                          removed_at: "2026-12-09T10:00:00.000Z",
                        },
                        error: null,
                      }),
                    };
                  },
                };
              },
            };
          }
          throw new Error(`Unexpected table read: ${table}`);
        },
      };
    },
  } as unknown as ServerClient;

  return { client, rpc, assignmentSelects, assignmentEqs, tables };
}

describe("evaluation-actions removed assignment wiring (AC5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue({
      status: "ok",
      user: { id: USER_ID, role: "katilimci" },
    });
  });

  it("saveEvaluationAnswerAction rejects a removed assignment before calling submit_response RPC", async () => {
    const { client, rpc, assignmentSelects, assignmentEqs, tables } =
      fakeRemovedAssignmentClient();
    mocks.createClient.mockResolvedValue(client);

    const result = await saveEvaluationAnswerAction({
      assignmentId: ASSIGNMENT_ID,
      questionId: QUESTION_ID,
      answer: { kind: "text", text: "Taslak cevap" },
      durationMs: 500,
    });

    expect(result).toEqual({
      ok: false,
      message: EVALUATION_ACTION_MESSAGES.notFound,
    });
    expect(tables).toEqual(["assignments"]);
    expect(assignmentSelects).toEqual([
      "id, rater_id, ratee_id, rater_type, status, period_id, removed_at",
    ]);
    expect(assignmentEqs).toEqual([["id", ASSIGNMENT_ID]]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("submitEvaluationAction rejects a removed assignment before calling submit_assignment RPC", async () => {
    const { client, rpc, assignmentSelects, assignmentEqs, tables } =
      fakeRemovedAssignmentClient();
    mocks.createClient.mockResolvedValue(client);

    const result = await submitEvaluationAction({ assignmentId: ASSIGNMENT_ID });

    expect(result).toEqual({
      ok: false,
      message: EVALUATION_ACTION_MESSAGES.notFound,
    });
    expect(tables).toEqual(["assignments"]);
    expect(assignmentSelects).toEqual([
      "id, rater_id, ratee_id, rater_type, status, period_id, removed_at",
    ]);
    expect(assignmentEqs).toEqual([["id", ASSIGNMENT_ID]]);
    expect(rpc).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
