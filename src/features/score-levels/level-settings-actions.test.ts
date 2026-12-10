import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<
    (allowed: readonly string[], options?: { supabase?: ServerClient; audit?: unknown }) => Promise<AuthResult>
  >(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  revalidatePath: vi.fn<(path: string) => void>(),
}));

vi.mock("@/lib/auth/guard", () => ({
  requireRole: mocks.requireRole,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { saveLevelSettingsAction } from "./level-settings-actions";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const L1 = "00000000-0000-4000-8000-000000000201";
const L2 = "00000000-0000-4000-8000-000000000202";

function fakeClient() {
  const ops: { table: string; op: string; payload?: unknown }[] = [];
  let levelListCall = 0;

  const client = {
    schema: () => ({
      from: (table: string) => {
        if (table === "periods") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { status: "draft", result_status: "pending" },
                  error: null,
                }),
              }),
            }),
          };
        }

        if (table === "score_levels") {
          return {
            select: () => ({
              eq: async () => {
                levelListCall += 1;
                if (levelListCall === 1) {
                  return {
                    data: [
                      { id: L1, label: "Gelişmeli", min_score: 1, max_score: 2.99, rater_type: null },
                      { id: L2, label: "Güçlü", min_score: 3, max_score: 5, rater_type: null },
                    ],
                    error: null,
                  };
                }
                return {
                  data: [
                    { id: L1, label: "Gelişmeli", min_score: 1, max_score: 2.5, rater_type: null },
                    { id: "new-1", label: "Öz Yüksek", min_score: 4, max_score: 5, rater_type: "self" },
                  ],
                  error: null,
                };
              },
            }),
            update: (payload: unknown) => {
              ops.push({ table, op: "update", payload });
              return {
                eq: () => ({
                  eq: async () => ({ data: null, error: null }),
                }),
              };
            },
            insert: async (payload: unknown) => {
              ops.push({ table, op: "insert", payload });
              return { data: null, error: null };
            },
            delete: () => {
              ops.push({ table, op: "delete" });
              return {
                eq: () => ({
                  in: async (_col: string, ids: string[]) => {
                    ops[ops.length - 1].payload = ids;
                    return { data: null, error: null };
                  },
                }),
              };
            },
          };
        }

        return {
          select: () => ({
            eq: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        };
      },
    }),
  } as unknown as ServerClient;

  return { client, ops };
}

describe("saveLevelSettingsAction Supabase/auth wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gates with requireRole(['program_ekibi']) and refuses unauthorized users", async () => {
    const { client, ops } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    const result = await saveLevelSettingsAction(PERIOD_ID, { loadedIds: [], levels: [] });

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requireRole).toHaveBeenCalledWith(["program_ekibi"], {
      supabase: client,
      audit: { resource: "save_score_levels", periodId: PERIOD_ID },
    });
    expect(ops).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("updates by id, inserts new rows, deletes only removed ids, and revalidates", async () => {
    const { client, ops } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: client,
    });

    const result = await saveLevelSettingsAction(PERIOD_ID, {
      loadedIds: [L1, L2],
      levels: [
        { id: L1, raterType: null, label: "Gelişmeli", minScore: "1", maxScore: "2,5" },
        { raterType: "self", label: "Öz Yüksek", minScore: "4", maxScore: "5" },
      ],
    });

    expect(result.ok).toBe(true);
    expect(ops).toEqual([
      {
        table: "score_levels",
        op: "update",
        payload: { label: "Gelişmeli", min_score: 1, max_score: 2.5 },
      },
      {
        table: "score_levels",
        op: "insert",
        payload: [
          { period_id: PERIOD_ID, label: "Öz Yüksek", min_score: 4, max_score: 5, rater_type: "self" },
        ],
      },
      {
        table: "score_levels",
        op: "delete",
        payload: [L2],
      },
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/donemler/${PERIOD_ID}/seviyeler`);
  });
});
