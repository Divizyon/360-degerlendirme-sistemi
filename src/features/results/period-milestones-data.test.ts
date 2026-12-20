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

import { getScopeMilestones } from "./period-milestones-data";

type Response = { data: unknown; error: { message: string; code?: string } | null };

/** deg360.period_milestones answers `milestones`, deg360.periods answers `periods`; records the calls. */
function fakeClient(milestones: Response, periods: Response = { data: [], error: null }) {
  const calls: Record<string, { columns?: string; in?: [string, string[]]; order?: string }> = {};
  const client = {
    schema(name: string) {
      if (name !== "deg360") throw new Error(name);
      return {
        from(table: string) {
          const call = (calls[table] = {} as (typeof calls)[string]);
          return {
            select(columns: string) {
              call.columns = columns;
              return {
                in(column: string, values: string[]) {
                  call.in = [column, values];
                  const response = table === "period_milestones" ? milestones : periods;
                  return Object.assign(Promise.resolve(response), {
                    order(order: string) {
                      call.order = order;
                      return Promise.resolve(response);
                    },
                  });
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

const label = (teamId: number) => ({ 1: "Divizyon Günlüğü", 2: "Marketplace" })[teamId] ?? `Ekip ${teamId}`;

describe("getScopeMilestones (Efe, 21 Ara)", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("reads the stages of every evaluation and merges identical ones", async () => {
    const shared = { title: "Showcase", subtitle: null, starts_on: "2026-12-19", ends_on: null, sort_order: 4 };
    const { client, calls } = fakeClient(
      {
        data: [
          { period_id: "p1", ...shared },
          { period_id: "p2", ...shared },
          { period_id: "p1", title: "Ana Envanter", subtitle: "Program başı", starts_on: "2026-11-19", ends_on: null, sort_order: 1 },
          { period_id: "p2", title: "Ana Envanter", subtitle: "Program başı", starts_on: "2026-11-19", ends_on: null, sort_order: 1 },
          { period_id: "p2", title: "Ek sunum", subtitle: null, starts_on: "2026-12-22", ends_on: null, sort_order: 5 },
        ],
        error: null,
      },
      { data: [{ id: "p1", team_id: 1 }, { id: "p2", team_id: 2 }], error: null },
    );
    signedIn(client);

    const stages = await getScopeMilestones(["p1", "p2"], label);
    expect(stages.map((stage) => [stage.title, stage.scopeLabel])).toEqual([
      ["Ana Envanter", null],
      ["Showcase", null],
      ["Ek sunum", "Marketplace"],
    ]);
    expect(calls.period_milestones).toEqual({
      columns: "period_id, title, subtitle, starts_on, ends_on, sort_order",
      in: ["period_id", ["p1", "p2"]],
      order: "sort_order",
    });
    expect(calls.periods?.in).toEqual(["id", ["p1", "p2"]]);
    expect(mocks.requireRole).toHaveBeenCalledWith(["program_ekibi"]);
  });

  it("does not break when the table does not exist (shared/dev database): no stages, no error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { client } = fakeClient({
      data: null,
      error: { code: "42P01", message: 'relation "deg360.period_milestones" does not exist' },
    });
    signedIn(client);

    await expect(getScopeMilestones(["p1"], label)).resolves.toEqual([]);
  });

  it("returns no stages when the query throws or the user is not program team", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.requireRole.mockRejectedValueOnce(new Error("network"));
    await expect(getScopeMilestones(["p1"], label)).resolves.toEqual([]);

    mocks.requireRole.mockResolvedValueOnce({ ok: false, message: "Yetkiniz yok" } as AuthResult);
    await expect(getScopeMilestones(["p1"], label)).resolves.toEqual([]);
  });

  it("does not query without evaluations", async () => {
    await expect(getScopeMilestones([], label)).resolves.toEqual([]);
    expect(mocks.requireRole).not.toHaveBeenCalled();
  });
});
