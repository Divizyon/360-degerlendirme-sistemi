import { describe, expect, it, vi } from "vitest";

import { cancelAccessRequest, decideAccessRequest, requestAccess } from "./access-requests";
import type { AccessRequestRow } from "./rpc-types";
import { ACCESS_REQUEST_MESSAGES, latestOwnAccessRequest, pendingAccessRequests } from "./rules";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const REQ = "33333333-3333-4333-8333-333333333333";
const ok = async () => ({ ok: true as const, userId: ME });
const dbError = (code: string) => Object.assign(new Error("db"), { code });

function row(over: Partial<AccessRequestRow>): AccessRequestRow {
  return {
    id: REQ,
    requester_id: OTHER,
    requester_name: "Deniz Test",
    kind: "peer_review",
    note: null,
    status: "pending",
    created_at: "2026-12-18T10:00:00Z",
    decided_by_name: null,
    decided_at: null,
    decision_note: null,
    ...over,
  };
}

describe("requestAccess", () => {
  it("authorizes first, trims the note and calls the database", async () => {
    const request = vi.fn(async () => {});
    expect(await requestAccess({ note: "  Gerekli  " }, { authorize: ok, request })).toEqual({ ok: true, data: null });
    expect(request).toHaveBeenCalledWith("Gerekli");
  });

  it("sends no note for an empty one", async () => {
    const request = vi.fn(async () => {});
    await requestAccess({ note: "   " }, { authorize: ok, request });
    expect(request).toHaveBeenCalledWith(undefined);
  });

  it("stops when not authorized and does not call the database", async () => {
    const request = vi.fn(async () => {});
    const result = await requestAccess({}, { authorize: async () => ({ ok: false, message: "Yetki yok" }), request });
    expect(result).toEqual({ ok: false, message: "Yetki yok" });
    expect(request).not.toHaveBeenCalled();
  });

  it("rejects a note over 500 characters", async () => {
    const result = await requestAccess({ note: "a".repeat(501) }, { authorize: ok, request: vi.fn() });
    expect(result).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.noteTooLong });
  });

  it("maps a rule error (pending request exists) without logging it", async () => {
    const logError = vi.fn();
    const result = await requestAccess({}, {
      authorize: ok,
      request: async () => {
        throw dbError("P0001");
      },
      logError,
    });
    expect(result).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.rejected });
    expect(logError).not.toHaveBeenCalled();
  });

  it("logs an unexpected error and shows a plain message", async () => {
    const logError = vi.fn();
    const result = await requestAccess({}, {
      authorize: ok,
      request: async () => {
        throw new Error("network");
      },
      logError,
    });
    expect(result).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.requestFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("cancelAccessRequest", () => {
  it("validates the id", async () => {
    const cancel = vi.fn();
    expect(await cancelAccessRequest({ requestId: "x" }, { authorize: ok, cancel })).toEqual({
      ok: false,
      message: ACCESS_REQUEST_MESSAGES.requestInvalid,
    });
    expect(cancel).not.toHaveBeenCalled();
  });

  it("cancels and maps a closed request to 'not pending'", async () => {
    expect(await cancelAccessRequest({ requestId: REQ }, { authorize: ok, cancel: async () => {} })).toEqual({
      ok: true,
      data: null,
    });
    const closed = await cancelAccessRequest({ requestId: REQ }, {
      authorize: ok,
      cancel: async () => {
        throw dbError("P0001");
      },
    });
    expect(closed).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.notPending });
  });
});

describe("decideAccessRequest", () => {
  it("approves another person's request", async () => {
    const decide = vi.fn(async () => {});
    const result = await decideAccessRequest(
      { requestId: REQ, approve: true },
      { authorize: ok, requesterOf: async () => OTHER, decide },
    );
    expect(result).toEqual({ ok: true, data: { approved: true } });
    expect(decide).toHaveBeenCalledWith(REQ, true, undefined);
  });

  it("refuses a decision on one's own request before the database", async () => {
    const decide = vi.fn();
    const result = await decideAccessRequest(
      { requestId: REQ, approve: false, note: "x" },
      { authorize: ok, requesterOf: async () => ME, decide },
    );
    expect(result).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.selfDecision });
    expect(decide).not.toHaveBeenCalled();
  });

  it("says not found for an unknown request and requires a decision", async () => {
    expect(
      await decideAccessRequest({ requestId: REQ, approve: true }, { authorize: ok, requesterOf: async () => null, decide: vi.fn() }),
    ).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.notFound });
    expect(
      await decideAccessRequest({ requestId: REQ }, { authorize: ok, requesterOf: async () => OTHER, decide: vi.fn() }),
    ).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.requestInvalid });
  });

  it("maps a forbidden database error", async () => {
    const result = await decideAccessRequest(
      { requestId: REQ, approve: true },
      {
        authorize: ok,
        requesterOf: async () => OTHER,
        decide: async () => {
          throw dbError("42501");
        },
      },
    );
    expect(result).toEqual({ ok: false, message: ACCESS_REQUEST_MESSAGES.forbidden });
  });
});

describe("rules", () => {
  it("lists pending requests oldest first", () => {
    const rows = [
      row({ id: "b", created_at: "2026-12-18T12:00:00Z" }),
      row({ id: "x", status: "approved" }),
      row({ id: "a", created_at: "2026-12-17T12:00:00Z" }),
    ];
    expect(pendingAccessRequests(rows).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("finds the person's latest request, ignoring cancelled ones and other people", () => {
    const rows = [
      row({ id: "old", requester_id: ME, status: "rejected", created_at: "2026-12-10T00:00:00Z" }),
      row({ id: "cancelled", requester_id: ME, status: "cancelled", created_at: "2026-12-12T00:00:00Z" }),
      row({ id: "other", requester_id: OTHER, created_at: "2026-12-15T00:00:00Z" }),
    ];
    expect(latestOwnAccessRequest(rows, ME)?.id).toBe("old");
    expect(latestOwnAccessRequest(rows, "nobody")).toBeNull();
  });
});
