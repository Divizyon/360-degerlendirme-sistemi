import {
  AuthApiError,
  AuthError,
  AuthInvalidJwtError,
  AuthRefreshDiscardedError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthUnknownError,
} from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { readUserId } from "./session-user";

describe("readUserId", () => {
  it("returns the user id when claims.sub is present and there is no error", () => {
    expect(
      readUserId({
        data: { claims: { sub: "00000000-0000-4000-8000-000000000001" } },
        error: null,
      }),
    ).toBe("00000000-0000-4000-8000-000000000001");
  });

  it("returns null when there is no error and data is null", () => {
    expect(readUserId({ data: null, error: null })).toBeNull();
  });

  it.each([undefined, "", "   ", 123])(
    "returns null when there is no error but claims.sub is missing or blank: %j",
    (sub) => {
      expect(readUserId({ data: { claims: { sub } }, error: null })).toBeNull();
    },
  );

  it("returns null for AuthSessionMissingError", () => {
    expect(
      readUserId({ data: null, error: new AuthSessionMissingError() }),
    ).toBeNull();
  });

  it("returns null for AuthInvalidJwtError", () => {
    expect(
      readUserId({
        data: null,
        error: new AuthInvalidJwtError("Invalid JWT signature"),
      }),
    ).toBeNull();
  });

  it.each([400, 401, 403])(
    "returns null for an AuthApiError with invalid-session status %i",
    (status) => {
      const error = new AuthApiError("Invalid session", status, "bad_jwt");
      expect(readUserId({ data: null, error })).toBeNull();
    },
  );

  it.each([0, 502, 503])(
    "throws AuthRetryableFetchError (status %i) so transient outages are logged",
    (status) => {
      const error = new AuthRetryableFetchError("Service unavailable", status);
      expect(() => readUserId({ data: null, error })).toThrow(error);
    },
  );

  it.each([500, 502, 503, 504, 429])(
    "throws AuthApiError with server or rate-limit status %i",
    (status) => {
      const error = new AuthApiError("Auth server error", status, "unexpected_failure");
      expect(() => readUserId({ data: null, error })).toThrow(error);
    },
  );

  it("throws AuthRefreshDiscardedError (status 409)", () => {
    const error = new AuthRefreshDiscardedError();
    expect(() => readUserId({ data: null, error })).toThrow(error);
  });

  it("throws AuthUnknownError and AuthError with no status", () => {
    const unknownError = new AuthUnknownError(
      "Unexpected response",
      new SyntaxError("Unexpected token"),
    );
    const statuslessAuthError = new AuthError("Unknown auth failure");

    expect(() => readUserId({ data: null, error: unknownError })).toThrow(
      unknownError,
    );
    expect(() => readUserId({ data: null, error: statuslessAuthError })).toThrow(
      statuslessAuthError,
    );
  });

  it("throws non-AuthError values even if they carry a 401 status property", () => {
    const plainError = Object.assign(new Error("boom"), { status: 401 });
    expect(() => readUserId({ data: null, error: plainError })).toThrow(
      plainError,
    );
  });
});
