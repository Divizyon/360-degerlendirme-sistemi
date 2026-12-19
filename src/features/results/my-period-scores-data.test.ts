import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import {
  getMyOverallScoresData,
  getMyPeriodScoresData,
  getMyScoreSummaryData,
} from "./my-period-scores-data";
import { RESULT_MESSAGES } from "./messages";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const USER_ID = "00000000-0000-4000-8000-000000000010";

describe("my-period-scores-data Supabase wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads only the overall score RPC with the period id", async () => {
    const rpc = vi.fn(async () => ({ data: [], error: null }));
    const fakeSupabase = {
      schema: vi.fn(() => ({ rpc })),
    } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const result = await getMyOverallScoresData(PERIOD_ID);

    expect(result).toEqual({ ok: true, data: { status: "not_computed" } });
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("get_my_scores", { p_period_id: PERIOD_ID });
  });

  it("loads the overall and type scores from one get_my_scores call (US 7.1.1)", async () => {
    const rpc = vi.fn(async (name: string) => ({
      data:
        name === "get_my_scores"
          ? [
              { evaluation_type: null, score: 3.5, hidden: false },
              { evaluation_type: "self", score: 4, hidden: false },
              { evaluation_type: "mentor", score: 3, hidden: false },
            ]
          : [
              { evaluation_type: "self", weight: 50 },
              { evaluation_type: "mentor", weight: 50 },
            ],
      error: null,
    }));
    const fakeSupabase = {
      schema: vi.fn(() => ({ rpc })),
    } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const result = await getMyScoreSummaryData(PERIOD_ID);

    expect(result).toEqual({
      ok: true,
      data: {
        overall: { status: "scored", score: 3.5 },
        typeScores: [
          { type: "self", status: "scored", score: 4 },
          { type: "mentor", status: "scored", score: 3 },
        ],
        weightBreakdown: {
          rows: [
            { kind: "included", type: "self", label: "Öz değerlendirme", weight: 50, score: { status: "scored", value: 4 } },
            { kind: "included", type: "mentor", label: "Mentor değerlendirmesi", weight: 50, score: { status: "scored", value: 3 } },
            { kind: "excluded", type: "teammate", label: "Akran değerlendirmesi", score: null },
            { kind: "excluded", type: "technical", label: "Teknik değerlendirme", score: null },
            { kind: "excluded", type: "baseline_inventory", label: "Başlangıç envanteri", score: null },
            { kind: "excluded", type: "end_inventory", label: "Bitiş envanteri", score: null },
          ],
          peerHidden: false,
          hasMissing: false,
        },
      },
    });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledWith("get_my_scores", { p_period_id: PERIOD_ID });
    expect(rpc).toHaveBeenCalledWith("get_my_self_gap_weights", { p_period_id: PERIOD_ID });
  });

  it("still loads the scores when the weights cannot be read (REV23)", async () => {
    const rpc = vi.fn(async (name: string) =>
      name === "get_my_scores"
        ? { data: [{ evaluation_type: null, score: 3.5, hidden: false }], error: null }
        : { data: null, error: { message: "permission denied", code: "42501" } },
    );
    const fakeSupabase = {
      schema: vi.fn(() => ({ rpc })),
    } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await getMyScoreSummaryData(PERIOD_ID);

    expect(result).toEqual({
      ok: true,
      data: { overall: { status: "scored", score: 3.5 }, typeScores: [], weightBreakdown: null },
    });
    consoleError.mockRestore();
  });

  it("does not call any RPC when authorization is denied for the overall score", async () => {
    const rpc = vi.fn();
    const schema = vi.fn(() => ({ rpc }));
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await getMyOverallScoresData(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(schema).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects an invalid period id without calling an RPC", async () => {
    const rpc = vi.fn();
    const schema = vi.fn(() => ({ rpc }));
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const result = await getMyOverallScoresData("invalid-period-id");

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.periodNotFound });
    expect(schema).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not call either RPC when authorization is denied", async () => {
    const schema = vi.fn();
    const fakeSupabase = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await getMyPeriodScoresData(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.connection).toHaveBeenCalledOnce();
    expect(mocks.requireRole).toHaveBeenCalledWith(
      ["katilimci", "mentor", "program_ekibi"],
      { supabase: fakeSupabase },
    );
    expect(schema).not.toHaveBeenCalled();
  });

  it("calls both score RPCs with the period id", async () => {
    const rpcCalls: [string, unknown][] = [];
    const rpc = vi.fn(async (name: string, args: unknown) => {
      rpcCalls.push([name, args]);
      return {
        data:
          name === "get_my_scores"
            ? [
                { evaluation_type: null, score: 3.8, hidden: false },
                { evaluation_type: "self", score: 4, hidden: false },
              ]
            : [],
        error: null,
      };
    });
    const fakeSupabase = {
      schema: vi.fn(() => ({ rpc })),
    } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const result = await getMyPeriodScoresData(PERIOD_ID);

    expect(result).toEqual({
      ok: true,
      data: {
        overall: { status: "scored", score: 3.8 },
        typeScores: [{ type: "self", status: "scored", score: 4 }],
        questionDetails: [],
        weightBreakdown: null,
      },
    });
    expect(rpcCalls).toEqual([
      ["get_my_scores", { p_period_id: PERIOD_ID }],
      ["get_my_question_scores", { p_period_id: PERIOD_ID }],
      ["get_my_self_gap_weights", { p_period_id: PERIOD_ID }],
    ]);
  });

  it("returns a generic message and logs technical RPC errors", async () => {
    const technicalMessage = "private database connection detail";
    const rpc = vi.fn(async () => ({
      data: null,
      error: { message: technicalMessage, code: "XX000" },
    }));
    const fakeSupabase = {
      schema: vi.fn(() => ({ rpc })),
    } as unknown as ServerClient;
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.createClient.mockResolvedValue(fakeSupabase);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "katilimci" },
      supabase: fakeSupabase,
    });

    const result = await getMyPeriodScoresData(PERIOD_ID);

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.loadFailed });
    expect(JSON.stringify(result)).not.toContain(technicalMessage);
    expect(consoleError).toHaveBeenCalledWith(
      "[getMyPeriodScoresData]",
      expect.objectContaining({ message: technicalMessage }),
    );
  });
});
