import { describe, expect, it } from "vitest";

import type { AuthResult, ServerClient } from "@/lib/auth/guard";
import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { toPeriodAuthorization } from "./period-access";

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("toPeriodAuthorization", () => {
  it("keeps only ok and userId when authorization succeeds", () => {
    const auth: AuthResult = {
      ok: true,
      user: { id: USER_ID, role: "program_ekibi" },
      supabase: {} as ServerClient,
    };

    expect(toPeriodAuthorization(auth)).toStrictEqual({
      ok: true,
      userId: USER_ID,
    });
  });

  it.each([
    AUTH_MESSAGES.notSignedIn,
    AUTH_MESSAGES.noRole,
    AUTH_MESSAGES.forbidden,
  ])("passes the denial message through as-is: %s", (message) => {
    const auth: AuthResult = { ok: false, message };

    expect(toPeriodAuthorization(auth)).toStrictEqual({
      ok: false,
      message,
    });
  });
});
