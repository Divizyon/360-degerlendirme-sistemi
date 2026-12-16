import { describe, expect, it } from "vitest";

import { PEER_REVIEW_GRANT_MESSAGES, REVOKE_REASON_MAX_LENGTH } from "./rules";
import { grantPeerReviewSchema, revokePeerReviewSchema } from "./schemas";

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("grantPeerReviewSchema", () => {
  it("accepts a user id", () => {
    expect(grantPeerReviewSchema.parse({ userId: USER_ID })).toEqual({ userId: USER_ID });
  });

  it("rejects a missing or invalid user id with a Turkish message", () => {
    for (const input of [{}, { userId: "" }, { userId: "abc" }]) {
      const result = grantPeerReviewSchema.safeParse(input);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(PEER_REVIEW_GRANT_MESSAGES.userInvalid);
    }
  });
});

describe("revokePeerReviewSchema", () => {
  it("trims the reason and drops an empty one", () => {
    expect(revokePeerReviewSchema.parse({ userId: USER_ID, reason: "  görev değişti " })).toEqual({
      userId: USER_ID,
      reason: "görev değişti",
    });
    expect(revokePeerReviewSchema.parse({ userId: USER_ID, reason: "   " })).toEqual({
      userId: USER_ID,
      reason: undefined,
    });
    expect(revokePeerReviewSchema.parse({ userId: USER_ID })).toEqual({ userId: USER_ID, reason: undefined });
  });

  it("rejects a reason longer than the limit", () => {
    const result = revokePeerReviewSchema.safeParse({
      userId: USER_ID,
      reason: "a".repeat(REVOKE_REASON_MAX_LENGTH + 1),
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(PEER_REVIEW_GRANT_MESSAGES.reasonTooLong);
  });
});
