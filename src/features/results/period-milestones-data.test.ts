import { afterEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<(allowed: readonly Role[]) => Promise<AuthResult>>(),
  connection: vi.fn<() => Promise<void>>(async () => undefined),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/auth/guard", () => ({ requireRole: mocks.requireRole }));

import { getPeriodMilestones } from "./period-milestones-data";

type Response = { data: unknown; error: { message: string; code?: string } | null };

/** A client whose `deg360.period_milestones` select answers with `response`; records the call. */
function fakeClient(response: Response) {
  const calls: { schema?: string; table?: string; columns?: string; eq?: [string, string]; order?: string } = {};
  const client = {
    schema(name: string) {
      calls.schema = name;
      return {
        from(table: string) {
          calls.table = table;
          return {
            select(columns: string) {
              calls.columns = columns;
              return {
                eq(column: string, value: string) {
                  calls.eq = [column, value];
                  return {
                    order(column: string) {
                      calls.order = column;
                      return Promise.resolve(response);
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
  return { client: client as unknown as ServerClient, calls };
}

function signedIn(client: ServerClient) {
  mocks.requireRole.mockResolvedValue({ ok: true, user: { id: "pe", role: "program_ekibi" }, supabase: client });
}

describe("getPeriodMilestones (Efe rev42)", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("reads the selected period's stages from deg360.period_milestones (local database)", async () => {
    const { client, calls } = fakeClient({
      data: [
        { title: "Showcase", subtitle: null, starts_on: "2026-12-19", ends_on: null, sort_order: 4 },
        { title: "Ana Envanter", subtitle: "Program başı", starts_on: "2026-11-19", ends_on: null, sort_order: 1 },
      ],
      error: null,
    });
    signedIn(client);

    await expect(getPeriodMilestones("p1")).resolves.toEqual([
      { title: "Ana Envanter", subtitle: "Program başı", startsOn: "2026-11-19", endsOn: null },
      { title: "Showcase", subtitle: null, startsOn: "2026-12-19", endsOn: null },
    ]);
    expect(calls).toEqual({
      schema: "deg360",
      table: "period_milestones",
      columns: "title, subtitle, starts_on, ends_on, sort_order",
      eq: ["period_id", "p1"],
      order: "sort_order",
    });
    expect(mocks.requireRole).toHaveBeenCalledWith(["program_ekibi"]);
  });

  it("does not break when the table does not exist (shared/dev database): no stages, no error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { client } = fakeClient({
      data: null,
      error: { code: "42P01", message: 'relation "deg360.period_milestones" does not exist' },
    });
    signedIn(client);

    await expect(getPeriodMilestones("p1")).resolves.toEqual([]);
  });

  it("returns no stages when the query throws or the user is not program team", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.requireRole.mockRejectedValueOnce(new Error("network"));
    await expect(getPeriodMilestones("p1")).resolves.toEqual([]);

    mocks.requireRole.mockResolvedValueOnce({ ok: false, message: "Yetkiniz yok" } as AuthResult);
    await expect(getPeriodMilestones("p1")).resolves.toEqual([]);
  });

  it("does not query without a selected period", async () => {
    await expect(getPeriodMilestones(null)).resolves.toEqual([]);
    expect(mocks.requireRole).not.toHaveBeenCalled();
  });
});
