import { describe, expect, it, vi } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";

import { recordScopeDenied } from "./scope-denied";

const PERIOD_ID = "00000000-0000-4000-8000-000000000101";

/** Fake client: records deg360.log_access_denied calls and answers with `error`. */
function fakeClient(error: { message: string } | null = null) {
  const rpc = vi.fn<(name: string, args: unknown) => Promise<{ data: null; error: { message: string } | null }>>(
    async () => ({ data: null, error }),
  );
  const schema = vi.fn<(name: string) => { rpc: typeof rpc }>(() => ({ rpc }));
  return { client: { schema } as unknown as ServerClient, schema, rpc };
}

describe("recordScopeDenied", () => {
  it("writes one forbidden denial with the resource and period id", async () => {
    const { client, schema, rpc } = fakeClient();
    const logError = vi.fn();

    await recordScopeDenied(client, "mentor_team_results_page", PERIOD_ID, logError);

    expect(schema).toHaveBeenCalledWith("deg360");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("log_access_denied", {
      p_resource: "mentor_team_results_page",
      p_detail: { reason: "forbidden", period_id: PERIOD_ID },
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it.each([["not-a-uuid"], [""], [42], [null], [undefined]])(
    "logs no period id when it is not a valid uuid: %s",
    async (periodId) => {
      const { client, rpc } = fakeClient();

      await recordScopeDenied(client, "my_feedback_page", periodId);

      expect(rpc).toHaveBeenCalledWith("log_access_denied", {
        p_resource: "my_feedback_page",
        p_detail: { reason: "forbidden" },
      });
    },
  );

  it("does not throw when the write fails; the error goes to logError", async () => {
    const { client, rpc } = fakeClient({ message: "permission denied" });
    const logError = vi.fn();

    await expect(recordScopeDenied(client, "mentor_team_results_page", PERIOD_ID, logError)).resolves.toBeUndefined();

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(expect.any(Error));
  });

  it("does not throw without logError either", async () => {
    const { client } = fakeClient({ message: "db down" });

    await expect(recordScopeDenied(client, "mentor_team_results_page", PERIOD_ID)).resolves.toBeUndefined();
  });
});
