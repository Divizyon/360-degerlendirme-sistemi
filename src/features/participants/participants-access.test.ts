// PO decision (22 Dec 2026, ADR-0005): person-level pages are for the program team only.
// Runs the real requireRole against a fake client that records every table read.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";
import { APP_ID, AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  connection: vi.fn<() => Promise<void>>(),
  createClient: vi.fn<() => Promise<ServerClient>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { getParticipantDirectoryData } from "./directory-data";
import { parseParticipantDetailParams } from "./participant-results";
import { getParticipantSprintResultsData } from "./participant-results-data";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const PARTICIPANT_ID = "11111111-1111-4111-8111-111111111111";

/** Every read after the role check returns no rows; `reads` keeps what was asked, in order. */
function fakeClient(role: Role) {
  const reads: string[] = [];
  const rpcs: { name: string; args: unknown }[] = [];

  const query = (rows: unknown[]) => {
    const builder: Record<string, unknown> = {
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null }),
    };
    for (const method of ["select", "eq", "in", "is", "not", "order", "range", "limit"]) {
      builder[method] = () => builder;
    }
    return builder;
  };

  const client = {
    auth: { getClaims: async () => ({ data: { claims: { sub: USER_ID } }, error: null }) },
    schema: (schema: string) => ({
      from: (table: string) => {
        reads.push(`${schema}.${table}`);
        return query(
          table === "user_roles" ? [{ expires_at: null, roles: { key: role, app_id: APP_ID } }] : [],
        );
      },
      rpc: async (name: string, args: unknown) => {
        rpcs.push({ name, args });
        return { data: null, error: null };
      },
    }),
  } as unknown as ServerClient;

  return { client, reads, rpcs };
}

const PAGES = [
  {
    page: "/katilimcilar",
    resource: "participants_page",
    load: () => getParticipantDirectoryData({}),
  },
  {
    page: "/katilimcilar/[participantId]",
    resource: "participant_results_page",
    load: () => getParticipantSprintResultsData(PARTICIPANT_ID, parseParticipantDetailParams({})),
  },
];

describe.each(PAGES)("$page access", ({ resource, load }) => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
  });

  it.each(["direktor", "mentor", "katilimci"] as const satisfies readonly Role[])(
    "rejects %s and reads nothing but the person's own role",
    async (role) => {
      const { client, reads, rpcs } = fakeClient(role);
      mocks.createClient.mockResolvedValue(client);

      expect(await load()).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
      expect(reads).toEqual(["ortak.user_roles"]);
      expect(rpcs).toEqual([
        {
          name: "log_access_denied",
          args: { p_resource: resource, p_detail: { reason: "forbidden" } },
        },
      ]);
    },
  );

  it("lets program_ekibi through to the data", async () => {
    const { client, reads, rpcs } = fakeClient("program_ekibi");
    mocks.createClient.mockResolvedValue(client);

    const result = await load();

    expect(result).not.toMatchObject({ message: AUTH_MESSAGES.forbidden });
    expect(reads.length).toBeGreaterThan(1);
    expect(rpcs).toEqual([]);
  });
});
