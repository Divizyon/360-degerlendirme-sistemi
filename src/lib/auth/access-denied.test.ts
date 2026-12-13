import { describe, expect, it, vi } from "vitest";

import { type AccessDeniedEntry, periodIdForLog, recordAccessDenied, writeAccessDenied } from "./access-denied";
import type { ServerClient } from "./guard";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const ENTRY: AccessDeniedEntry = { resource: "results_page", reason: "forbidden", periodId: PERIOD_ID };

describe("periodIdForLog", () => {
  it("keeps a valid uuid and drops anything else from the address", () => {
    expect(periodIdForLog(PERIOD_ID)).toBe(PERIOD_ID);
    for (const value of ["not-a-uuid", "", "<script>", 42, null, undefined, { id: PERIOD_ID }]) {
      expect(periodIdForLog(value)).toBeNull();
    }
  });
});

describe("recordAccessDenied", () => {
  it("writes the entry", async () => {
    const logAccessDenied = vi.fn(async () => {});
    await recordAccessDenied({ logAccessDenied }, ENTRY);
    expect(logAccessDenied).toHaveBeenCalledExactlyOnceWith(ENTRY);
  });

  it("requires a logger: deps without logAccessDenied do not type-check", () => {
    // Never called; the check is done by typecheck.
    const withoutLogger = () =>
      // @ts-expect-error logAccessDenied is required so a real connection cannot forget it
      recordAccessDenied({}, ENTRY);
    expect(typeof withoutLogger).toBe("function");
  });

  it("never throws: a failed write goes to the server log", async () => {
    const error = new Error("audit down");
    const logError = vi.fn();
    await expect(
      recordAccessDenied({ logAccessDenied: async () => Promise.reject(error), logError }, ENTRY),
    ).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith(error);
  });
});

describe("writeAccessDenied", () => {
  function fakeClient(error: { message: string } | null = null) {
    const calls: { schema?: string; fn?: string; args?: unknown }[] = [];
    const supabase = {
      schema: (schema: string) => ({
        rpc: async (fn: string, args: unknown) => {
          calls.push({ schema, fn, args });
          return { data: null, error };
        },
      }),
    } as unknown as ServerClient;
    return { supabase, calls };
  }

  it("calls deg360.log_access_denied with the reason and the period", async () => {
    const { supabase, calls } = fakeClient();
    await writeAccessDenied(supabase, ENTRY);
    expect(calls).toEqual([
      {
        schema: "deg360",
        fn: "log_access_denied",
        args: { p_resource: "results_page", p_detail: { reason: "forbidden", period_id: PERIOD_ID } },
      },
    ]);
  });

  it("leaves the period out when there is none", async () => {
    const { supabase, calls } = fakeClient();
    await writeAccessDenied(supabase, { resource: "periods:update", reason: "no_role", periodId: null });
    expect(calls[0]?.args).toEqual({ p_resource: "periods:update", p_detail: { reason: "no_role" } });
  });

  it("throws when the database returns an error", async () => {
    const { supabase } = fakeClient({ message: "permission denied" });
    await expect(writeAccessDenied(supabase, ENTRY)).rejects.toThrow("Could not log access denial");
  });
});
