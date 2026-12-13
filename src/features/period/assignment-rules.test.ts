import { describe, expect, it } from "vitest";
import { ASSIGNMENT_RELATIONS, type AssignmentRelation } from "./assignments";
import {
  ASSIGNMENT_RULE_MESSAGES as MSG,
  PERIOD_STATUSES,
  checkAddAssignment,
  checkNotDuplicate,
  checkPeriodAllowsChange,
  checkRemoveAssignment,
  checkSelfRelation,
  type AssignmentKey,
  type PeriodStatus,
} from "./assignment-rules";

// Sample ids only.
const peer: AssignmentKey = { evaluatorId: "u-01", evaluateeId: "u-02", relation: "peer" };
const self: AssignmentKey = { evaluatorId: "u-01", evaluateeId: "u-01", relation: "self" };

describe("rule: a person can be assigned to themself only with self", () => {
  it("accepts self for the same person", () => {
    expect(checkSelfRelation(self)).toEqual({ ok: true });
  });

  it.each(ASSIGNMENT_RELATIONS.filter((r) => r !== "self"))(
    "rejects %s for the same person",
    (relation) => {
      expect(
        checkSelfRelation({ evaluatorId: "u-01", evaluateeId: "u-01", relation }),
      ).toEqual({ ok: false, message: MSG.selfOnlyAsSelf });
    },
  );

  it("rejects self between two different people", () => {
    expect(
      checkSelfRelation({ evaluatorId: "u-01", evaluateeId: "u-02", relation: "self" }),
    ).toEqual({ ok: false, message: MSG.selfRequiresSamePerson });
  });

  it("accepts non-self relations between different people", () => {
    expect(checkSelfRelation(peer)).toEqual({ ok: true });
  });
});

describe("relations (T1.3.3 AC1)", () => {
  it("includes directorate relations in both directions", () => {
    expect(ASSIGNMENT_RELATIONS).toEqual([
      "self",
      "peer",
      "mentor_to_member",
      "member_to_mentor",
      "directorate_to_member",
      "member_to_directorate",
    ]);
  });

  it.each<AssignmentRelation>(["directorate_to_member", "member_to_directorate"])(
    "accepts adding %s in a draft period",
    (relation) => {
      expect(
        checkAddAssignment({
          status: "draft",
          existing: [],
          candidate: { evaluatorId: "dir-01", evaluateeId: "u-01", relation },
        }),
      ).toEqual({ ok: true });
    },
  );

  it("rejects a duplicate directorate assignment", () => {
    const lead: AssignmentKey = {
      evaluatorId: "dir-01",
      evaluateeId: "u-01",
      relation: "directorate_to_member",
    };
    expect(checkNotDuplicate([lead], { ...lead })).toEqual({
      ok: false,
      message: MSG.duplicate,
    });
  });
});

describe("rule: no second assignment for the same evaluator + evaluatee + relation", () => {
  it("rejects an exact duplicate", () => {
    expect(checkNotDuplicate([self, peer], { ...peer })).toEqual({
      ok: false,
      message: MSG.duplicate,
    });
  });

  it("accepts the same pair with a different relation", () => {
    expect(
      checkNotDuplicate([peer], { ...peer, relation: "mentor_to_member" }),
    ).toEqual({ ok: true });
  });

  it("accepts the reverse direction", () => {
    expect(
      checkNotDuplicate([peer], { evaluatorId: "u-02", evaluateeId: "u-01", relation: "peer" }),
    ).toEqual({ ok: true });
  });

  it("accepts when there are no existing assignments", () => {
    expect(checkNotDuplicate([], peer)).toEqual({ ok: true });
  });
});

describe("rule: period status decides what can change", () => {
  it("knows every period status", () => {
    expect(PERIOD_STATUSES).toEqual(["draft", "active", "closed", "approved", "published"]);
  });

  it.each<[PeriodStatus, boolean, boolean]>([
    ["draft", true, true],
    ["active", false, true],
    ["closed", false, false],
    ["approved", false, false],
    ["published", false, false],
  ])("%s → add: %s, remove: %s", (status, canAdd, canRemove) => {
    expect(checkPeriodAllowsChange(status, "add")).toEqual(
      canAdd ? { ok: true } : { ok: false, message: MSG.addNotAllowed },
    );
    expect(checkPeriodAllowsChange(status, "remove")).toEqual(
      canRemove ? { ok: true } : { ok: false, message: MSG.removeNotAllowed },
    );
  });
});

describe("checkAddAssignment", () => {
  it("accepts a valid assignment in a draft period", () => {
    expect(checkAddAssignment({ status: "draft", existing: [self], candidate: peer })).toEqual({
      ok: true,
    });
  });

  it("rejects adding in an active period", () => {
    expect(checkAddAssignment({ status: "active", existing: [], candidate: peer })).toEqual({
      ok: false,
      message: MSG.addNotAllowed,
    });
  });

  it("rejects a person assigned to themself as peer", () => {
    expect(
      checkAddAssignment({
        status: "draft",
        existing: [],
        candidate: { evaluatorId: "u-01", evaluateeId: "u-01", relation: "peer" },
      }),
    ).toEqual({ ok: false, message: MSG.selfOnlyAsSelf });
  });

  it("rejects a duplicate", () => {
    expect(checkAddAssignment({ status: "draft", existing: [peer], candidate: peer })).toEqual({
      ok: false,
      message: MSG.duplicate,
    });
  });

  it("reports the period status first when several rules fail", () => {
    expect(
      checkAddAssignment({ status: "closed", existing: [peer], candidate: peer }),
    ).toEqual({ ok: false, message: MSG.addNotAllowed });
  });
});

describe("checkRemoveAssignment", () => {
  it.each<[PeriodStatus, boolean]>([
    ["draft", true],
    ["active", true],
    ["closed", false],
    ["approved", false],
    ["published", false],
  ])("%s → allowed: %s", (status, allowed) => {
    expect(checkRemoveAssignment({ status })).toEqual(
      allowed ? { ok: true } : { ok: false, message: MSG.removeNotAllowed },
    );
  });
});
