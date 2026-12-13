import { describe, expect, it } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  OTP_MESSAGES,
  sendCodeErrorMessage,
  verifyCodeErrorMessage,
} from "./otp-errors";

describe("sendCodeErrorMessage", () => {
  it.each(["otp_disabled", "signup_disabled", "user_not_found"])(
    "says no account exists for %s",
    (code) => {
      expect(sendCodeErrorMessage({ code, status: 422 })).toBe(
        OTP_MESSAGES.noAccount,
      );
    },
  );

  it("tells the user to wait when sending is rate limited", () => {
    expect(
      sendCodeErrorMessage({ code: "over_email_send_rate_limit", status: 429 }),
    ).toBe(OTP_MESSAGES.sendRateLimited);
    expect(sendCodeErrorMessage({ status: 429 })).toBe(
      OTP_MESSAGES.sendRateLimited,
    );
  });

  it("falls back to a generic send failure", () => {
    expect(
      sendCodeErrorMessage({ code: "unexpected_failure", status: 500 }),
    ).toBe(OTP_MESSAGES.sendFailed);
    expect(sendCodeErrorMessage(null)).toBe(OTP_MESSAGES.sendFailed);
  });
});

describe("verifyCodeErrorMessage", () => {
  it("uses one message for a wrong or expired code", () => {
    expect(verifyCodeErrorMessage({ code: "otp_expired", status: 403 })).toBe(
      OTP_MESSAGES.invalidOrExpired,
    );
    expect(verifyCodeErrorMessage({ status: 403 })).toBe(
      OTP_MESSAGES.invalidOrExpired,
    );
  });

  it("tells the user to wait after too many attempts", () => {
    expect(
      verifyCodeErrorMessage({ code: "over_request_rate_limit", status: 429 }),
    ).toBe(OTP_MESSAGES.verifyRateLimited);
  });

  it("falls back to the generic sign-in failure", () => {
    expect(verifyCodeErrorMessage({ status: 500 })).toBe(
      AUTH_MESSAGES.signInFailed,
    );
  });
});
