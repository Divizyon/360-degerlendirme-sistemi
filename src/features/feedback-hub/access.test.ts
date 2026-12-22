import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES, type Role } from "@/lib/auth/roles";

const mocks = vi.hoisted(() => ({
  currentRole: "katilimci" as Role,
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

import { getMyFeedbackPageData } from "@/features/my-feedback/data";

import { parseGivenFeedbackParams } from "./given-feedback";
import { getGivenFeedbackData } from "./given-feedback-data";
import { parseReceivedEvaluationsParams } from "./received-evaluations";
import { getReceivedEvaluationsData } from "./received-evaluations-data";

const USER_ID = "00000000-0000-4000-8000-000000000010";

function createEmptySupabaseStub() {
  const queryResult = { data: [], error: null };
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.neq = () => chain;
  chain.is = () => chain;
  chain.in = () => chain;
  chain.order = () => chain;
  chain.maybeSingle = () => Promise.resolve({ data: null, error: null });
  chain.then = (resolve: (value: typeof queryResult) => unknown) =>
    Promise.resolve(queryResult).then(resolve);

  const from = vi.fn(() => chain);
  const rpc = vi.fn(() => Promise.resolve(queryResult));
  const schema = vi.fn(() => ({ from, rpc }));

  return {
    client: { schema } as unknown as ServerClient,
    schema,
  };
}

describe("feedback-hub role access (mentor and program_ekibi only)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connection.mockResolvedValue(undefined);
    mocks.requireRole.mockImplementation(async (allowed, options) => {
      if (!allowed.includes(mocks.currentRole)) {
        return { ok: false, message: AUTH_MESSAGES.forbidden };
      }
      return {
        ok: true,
        user: { id: USER_ID, role: mocks.currentRole },
        supabase: options?.supabase as ServerClient,
      };
    });
  });

  it.each(["katilimci", "direktor"] as const)(
    "denies %s on given feedback, received evaluations, and my feedback without querying",
    async (role) => {
      mocks.currentRole = role;
      const { client, schema } = createEmptySupabaseStub();
      mocks.createClient.mockResolvedValue(client);

      const given = await getGivenFeedbackData(parseGivenFeedbackParams({}));
      const received = await getReceivedEvaluationsData(
        parseReceivedEvaluationsParams({}),
      );
      const mine = await getMyFeedbackPageData(null);

      expect(given).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
      expect(received).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
      expect(mine).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
      expect(schema).not.toHaveBeenCalled();

      for (const call of mocks.requireRole.mock.calls) {
        expect(call[0]).toEqual(["mentor", "program_ekibi"]);
      }
    },
  );

  it.each(["mentor", "program_ekibi"] as const)(
    "allows %s on given feedback, received evaluations, and my feedback",
    async (role) => {
      mocks.currentRole = role;
      const { client } = createEmptySupabaseStub();
      mocks.createClient.mockResolvedValue(client);

      const given = await getGivenFeedbackData(parseGivenFeedbackParams({}));
      const received = await getReceivedEvaluationsData(
        parseReceivedEvaluationsParams({}),
      );
      const mine = await getMyFeedbackPageData(null);

      expect(given.ok).toBe(true);
      expect(received.ok).toBe(true);
      expect(mine.ok).toBe(true);
    },
  );
});
