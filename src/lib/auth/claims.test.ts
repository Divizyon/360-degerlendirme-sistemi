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

import { readUserId } from "./claims";

const USER_ID = "11111111-1111-1111-1111-111111111111";

describe("readUserId", () => {
  it("returns claims.sub when there is no error", () => {
    expect(readUserId({ data: { claims: { sub: USER_ID } }, error: null })).toBe(USER_ID);
  });

  it("returns null when there is no error and no data", () => {
    expect(readUserId({ data: null, error: null })).toBeNull();
  });

  it.each([undefined, "", "   ", 123])("returns null for a missing or blank sub: %j", (sub) => {
    expect(readUserId({ data: { claims: { sub } }, error: null })).toBeNull();
  });

  it("returns null when there is no session", () => {
    expect(readUserId({ data: null, error: new AuthSessionMissingError() })).toBeNull();
  });

  it("returns null for an invalid token", () => {
    const error = new AuthInvalidJwtError("Invalid JWT signature");
    expect(readUserId({ data: null, error })).toBeNull();
  });

  it.each([400, 401, 403])("returns null for an auth error with status %i", (status) => {
    const error = new AuthApiError("Invalid session", status, "bad_jwt");
    expect(readUserId({ data: null, error })).toBeNull();
  });

  it.each([0, 502, 503])("throws a temporary fetch error (status %i)", (status) => {
    const error = new AuthRetryableFetchError("Service unavailable", status);
    expect(() => readUserId({ data: null, error })).toThrow(error);
  });

  it.each([429, 500, 502, 503, 504])("throws an auth server error with status %i", (status) => {
    const error = new AuthApiError("Auth server error", status, "unexpected_failure");
    expect(() => readUserId({ data: null, error })).toThrow(error);
  });

  it("throws a discarded refresh (status 409)", () => {
    const error = new AuthRefreshDiscardedError();
    expect(() => readUserId({ data: null, error })).toThrow(error);
  });

  it("throws unknown auth errors and auth errors without a status", () => {
    const unknown = new AuthUnknownError("Unexpected response", new SyntaxError("x"));
    const statusless = new AuthError("Unknown auth failure");
    expect(() => readUserId({ data: null, error: unknown })).toThrow(unknown);
    expect(() => readUserId({ data: null, error: statusless })).toThrow(statusless);
  });

  it("throws a non-auth error even with a 401 status", () => {
    const error = Object.assign(new Error("boom"), { status: 401 });
    expect(() => readUserId({ data: null, error })).toThrow(error);
  });
});
