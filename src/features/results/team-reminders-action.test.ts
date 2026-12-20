// sendTeamRemindersAction wiring (Efe rev47): role check, input check, and that only the
// chosen team's people get a reminder row. The rules themselves are tested in reminders.test.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn<(allowed: readonly Role[], options?: unknown) => Promise<AuthResult>>(),
  requirePermission: vi.fn(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/guard", () => ({ requireRole: mocks.requireRole, requirePermission: mocks.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { sendTeamRemindersAction } from "./actions";
import { REMINDER_MESSAGES } from "./reminders";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";
const IN_TEAM = "00000000-0000-4000-8000-000000000002";
const OTHER_TEAM = "00000000-0000-4000-8000-000000000003";

const ASSIGNMENTS = [
  { id: "a-1", rater_id: IN_TEAM, rater_team_id: 7, rater_type: "self", status: "pending", removed_at: null, last_reminded_at: null },
  { id: "a-2", rater_id: OTHER_TEAM, rater_team_id: 8, rater_type: "self", status: "pending", removed_at: null, last_reminded_at: null },
];

/** Fake deg360 client: records the tables used, the assignments columns and the notification inserts. */
function fakeClient() {
  const tables: string[] = [];
  const inserts: unknown[] = [];
  const selects: string[] = [];
  const chain = (data: unknown) => {
    const query = {
      eq: () => query,
      in: () => query,
      is: () => query,
      gte: () => query,
      order: () => query,
      range: async (from: number, to: number) => ({ data: (data as unknown[]).slice(from, to + 1), error: null }),
      maybeSingle: async () => ({ data, error: null }),
      then: (resolve: (value: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve),
    };
    return query;
  };
  const client = {
    schema: () => ({
      from(table: string) {
        tables.push(table);
        return {
          select(columns: string) {
            if (table === "assignments") selects.push(columns);
            if (table === "periods") return chain({ id: PERIOD_ID, status: "active" });
            if (table === "assignments") return chain(ASSIGNMENTS);
            return chain([]);
          },
          insert: async (rows: unknown) => {
            inserts.push(rows);
            return { error: null };
          },
          update: () => chain(null),
        };
      },
    }),
  };
  return { client: client as unknown as ServerClient, tables, inserts, selects };
}

describe("sendTeamRemindersAction (Efe rev47)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks the program_ekibi role first and touches no table when denied", async () => {
    const { client, tables } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: false, message: AUTH_MESSAGES.forbidden });

    expect(await sendTeamRemindersAction(PERIOD_ID, "7")).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(mocks.requireRole).toHaveBeenCalledWith(["program_ekibi"], {
      supabase: client,
      audit: { resource: "send_team_reminder", periodId: PERIOD_ID },
    });
    expect(tables).toEqual([]);
  });

  it("rejects an invalid team without reading", async () => {
    const { client, tables } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: true, user: { id: "pe", role: "program_ekibi" }, supabase: client });

    expect(await sendTeamRemindersAction(PERIOD_ID, ["7"])).toEqual({ ok: false, message: REMINDER_MESSAGES.invalidInput });
    expect(await sendTeamRemindersAction("bad", "7")).toEqual({ ok: false, message: REMINDER_MESSAGES.invalidInput });
    expect(tables).toEqual([]);
  });

  it("reminds only the team's people (chosen on the server) and refreshes the pages", async () => {
    const { client, inserts, selects } = fakeClient();
    mocks.createClient.mockResolvedValue(client);
    mocks.requireRole.mockResolvedValue({ ok: true, user: { id: "pe", role: "program_ekibi" }, supabase: client });

    expect(await sendTeamRemindersAction(PERIOD_ID, "7")).toEqual({ ok: true, data: { sent: 1, skipped: 0 } });
    expect(selects[0]).toContain("rater_team_id");
    expect(inserts).toEqual([[{ user_id: IN_TEAM, period_id: PERIOD_ID, kind: "reminder", remaining_count: 1 }]]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/genel-bakis", "layout");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/ilerleme");
  });
});
