import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<(allowed: readonly Role[], options?: { supabase?: ServerClient }) => Promise<AuthResult>>(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  connection: vi.fn<() => Promise<void>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/auth/guard", () => ({ requireRole: mocks.requireRole }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { getMyInventoryProgressData } from "./my-inventory-progress-data";
import { RESULT_MESSAGES } from "./messages";

const USER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";

const sectionRow = {
  participant_id: USER,
  iteration_id: 7,
  team_id: 9,
  section: "İletişim",
  section_position: 1,
  baseline_score: 2,
  end_score: 3,
  inventory_gap: 1,
  compared_question_count: 2,
};
const answerRow = {
  participant_id: USER,
  iteration_id: 7,
  team_id: 9,
  section: "İletişim",
  position: 1,
  inventory_question_id: "q1",
  question_text: "Açık soru",
  baseline_answers: ["önce"],
  end_answers: ["sonra"],
  is_changed: true,
};

describe("getMyInventoryProgressData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it("checks allowed roles before querying, and makes no RPC call when denied", async () => {
    const schema = vi.fn();
    const client = { schema } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await getMyInventoryProgressData(null);

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requireRole).toHaveBeenCalledWith(
      ["katilimci", "mentor", "program_ekibi"],
      { supabase: client },
    );
    expect(schema).not.toHaveBeenCalled();
  });

  it("passes only the authenticated user's id to both inventory RPCs and never accepts a caller-supplied id", async () => {
    const rpcCalls: [string, unknown][] = [];
    const client = {
      schema: (schemaName: string) => {
        if (schemaName === "deg360") {
          return {
            rpc: async (name: string, args: unknown) => {
              rpcCalls.push([name, args]);
              return {
                data: name === "get_inventory_section_progress" ? [sectionRow] : [answerRow],
                error: null,
              };
            },
          };
        }
        return {
          from: (table: string) => ({
            select: () => ({
              in: async () => ({
                data: table === "iterations" ? [{ id: 7, name: "Güz" }] : [{ id: 9, name: "Mobil" }],
                error: null,
              }),
            }),
          }),
        };
      },
    } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER, role: "katilimci" },
      supabase: client,
    });

    const result = await getMyInventoryProgressData(OTHER);

    expect(result.ok).toBe(true);
    expect(rpcCalls).toHaveLength(2);
    expect(rpcCalls).toEqual(
      expect.arrayContaining([
        ["get_inventory_section_progress", { p_participant_id: USER }],
        ["get_inventory_answer_changes", { p_participant_id: USER }],
      ]),
    );
    expect(JSON.stringify(rpcCalls)).not.toContain(OTHER);
  });

  it("rejects malformed RPC rows through Zod and returns the generic load message", async () => {
    const rpc = vi.fn(async (name: string) => ({
      data: name === "get_inventory_section_progress" ? [sectionRow] : [{ ...answerRow, team_id: undefined }],
      error: null,
    }));
    const client = { schema: () => ({ rpc }) } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER, role: "katilimci" },
      supabase: client,
    });

    const result = await getMyInventoryProgressData(null);

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.loadFailed });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("returns a generic message when an RPC fails", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: "sensitive database detail" } }));
    const client = { schema: () => ({ rpc }) } as unknown as ServerClient;
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER, role: "katilimci" },
      supabase: client,
    });

    const result = await getMyInventoryProgressData(null);

    expect(result).toEqual({ ok: false, message: RESULT_MESSAGES.loadFailed });
    expect(JSON.stringify(result)).not.toContain("sensitive database detail");
  });
});
