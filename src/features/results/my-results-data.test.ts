import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<
    (allowed: readonly Role[], options?: { supabase?: ServerClient }) => Promise<AuthResult>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth/guard", () => ({
  requireRole: mocks.requireRole,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

import { getMyPeriodResultsData, getMyResultPeriodsData } from "./my-results-data";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const USER_ID = "00000000-0000-4000-8000-000000000010";
const MENTOR_ID = "00000000-0000-4000-8000-000000000041";

describe("my-results-data Supabase wiring (US 3.2.2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it("awaits connection(), enforces requireRole, and queries nothing when denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: false,
      message: AUTH_MESSAGES.forbidden,
    });

    const listResult = await getMyResultPeriodsData();
    const detailResult = await getMyPeriodResultsData(PERIOD_ID);

    expect(listResult).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(detailResult).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.connection).toHaveBeenCalledTimes(2);
    expect(mocks.requireRole).toHaveBeenCalledWith(
      ["katilimci", "mentor", "program_ekibi"],
      { supabase: fakeSupabase },
    );
    expect(schema).not.toHaveBeenCalled();
  });

  it("getMyResultPeriodsData reads get_my_results without a period and periods by result_status = published", async () => {
    const rpcCalls: [string, unknown][] = [];
    const periodsEq: [string, unknown][] = [];
    const fromCalls: string[] = [];

    const fakeSupabase = {
      schema: (schemaName: string) => {
        if (schemaName === "ortak") {
          return {
            from: (table: string) => {
              fromCalls.push(`ortak.${table}`);
              return {
                select: () => ({
                  in: async () => ({ data: [], error: null }),
                }),
              };
            },
          };
        }

        return {
          rpc: async (fn: string, args: unknown) => {
            rpcCalls.push([fn, args]);
            return {
              data: [
                {
                  period_id: PERIOD_ID,
                  competency_id: "c1",
                  rater_type: "teammate",
                  rater_id: null,
                  avg_score: 4.2,
                  rater_count: 3,
                  hidden_by_threshold: false,
                },
              ],
              error: null,
            };
          },
          from: (table: string) => {
            fromCalls.push(`deg360.${table}`);
            return {
              select: () => {
              if (table === "periods") {
                return {
                  in: () => ({
                    eq: async (col: string, val: unknown) => {
                      periodsEq.push([col, val]);
                      return {
                        data: [
                          {
                            id: PERIOD_ID,
                            title: "Sprint 4",
                            sprint_id: null,
                            team_id: null,
                            ends_at: "2026-12-01T20:59:00Z",
                            published_at: "2026-12-03T10:00:00Z",
                            status: "closed",
                            result_status: "published",
                          },
                        ],
                        error: null,
                      };
                    },
                  }),
                };
              }
              throw new Error(`Unexpected table: ${table}`);
              },
            };
          },
        };
      },
    } as unknown as ServerClient;

    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const res = await getMyResultPeriodsData();
    expect(res).toEqual({
      ok: true,
      data: [{ id: PERIOD_ID, title: "Sprint 4", publishedAt: "2026-12-03T10:00:00Z" }],
    });
    expect(rpcCalls).toEqual([["get_my_results", undefined]]);
    expect(periodsEq).toEqual([["result_status", "published"]]);
    expect(fromCalls).not.toContain("deg360.participant_results");
    expect(fromCalls).not.toContain("deg360.score_levels");
  });

  it("getMyPeriodResultsData reads get_my_results(p_period_id), calls get_my_comments_v3, and selects only id, name, surname from ortak.users", async () => {
    const selectedColumns = new Map<string, string>();
    const rpcCalls: [string, unknown][] = [];
    const fromCalls: string[] = [];

    const fakeSupabase = {
      schema: (schemaName: string) => {
        if (schemaName === "ortak") {
          return {
            from: (table: string) => {
              fromCalls.push(`ortak.${table}`);
              return {
                select: (columns: string) => {
                selectedColumns.set(`ortak.${table}`, columns);
                return {
                  in: async () => ({
                    data: [{ id: MENTOR_ID, name: "Cem", surname: "Arslan" }],
                    error: null,
                  }),
                };
                },
              };
            },
          };
        }

        return {
          rpc: async (fn: string, args: unknown) => {
            rpcCalls.push([fn, args]);
            if (fn === "get_my_self_gap_weights") {
              return {
                data: [
                  { evaluation_type: "teammate", weight: 60 },
                  { evaluation_type: "mentor", weight: 40 },
                ],
                error: null,
              };
            }
            if (fn === "get_my_results") {
              return {
                data: [
                  {
                    period_id: PERIOD_ID,
                    competency_id: "c1",
                    rater_type: "teammate",
                    rater_id: null,
                    avg_score: 4.2,
                    rater_count: 3,
                    hidden_by_threshold: false,
                  },
                  {
                    period_id: PERIOD_ID,
                    competency_id: "c1",
                    rater_type: "mentor",
                    rater_id: null,
                    avg_score: 4.5,
                    rater_count: 1,
                    hidden_by_threshold: false,
                  },
                  {
                    period_id: PERIOD_ID,
                    competency_id: "c1",
                    rater_type: "mentor",
                    rater_id: MENTOR_ID,
                    avg_score: 4.5,
                    rater_count: 1,
                    hidden_by_threshold: false,
                  },
                ],
                error: null,
              };
            }
            return {
              data: [
                {
                  competency_id: "c1",
                  competency_name: "İletişim",
                  rater_type: "mentor",
                  comment_kind: "strength",
                  texts: ["Mentor yorumu"],
                  rater_id: MENTOR_ID,
                },
              ],
              error: null,
            };
          },
          from: (table: string) => {
            fromCalls.push(`deg360.${table}`);
            return {
              select: (columns: string) => {
              selectedColumns.set(`deg360.${table}`, columns);
              if (table === "periods") {
                return {
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: {
                        id: PERIOD_ID,
                        title: "Sprint 4",
                        sprint_id: null,
                        team_id: null,
                        status: "closed",
                        result_status: "published",
                        source: "system",
                      },
                      error: null,
                    }),
                  }),
                };
              }
              if (table === "competencies") {
                return {
                  in: async () => ({
                    data: [{ id: "c1", name: "İletişim" }],
                    error: null,
                  }),
                };
              }
              throw new Error(`Unexpected table: ${table}`);
              },
            };
          },
        };
      },
    } as unknown as ServerClient;

    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const res = await getMyPeriodResultsData(PERIOD_ID);
    expect(res.ok).toBe(true);
    expect(rpcCalls).toEqual(
      expect.arrayContaining([
        ["get_my_results", { p_period_id: PERIOD_ID }],
        ["get_my_comments_v3", { p_period_id: PERIOD_ID }],
        ["get_my_self_gap_weights", { p_period_id: PERIOD_ID }],
      ]),
    );
    expect(rpcCalls).toHaveLength(3);
    expect(selectedColumns.get("ortak.users")).toBe("id, name, surname");
    // B-19: katılımcı ağırlıkları tablodan değil, get_my_self_gap_weights RPC'sinden okur.
    expect(fromCalls).not.toContain("deg360.period_type_weights");
    expect(fromCalls).not.toContain("deg360.participant_results");
    expect(fromCalls).not.toContain("deg360.score_levels");
  });
});
