import { describe, expect, it } from "vitest";

import { rangesOverlap, SPRINT_MESSAGES, sprintFormSchema, sprintFormSchemaFor } from "./schemas";

const ITERATION = { id: 7, startsOn: "2026-09-01", endsOn: "2027-01-31" };
const EXISTING = [{ id: 1, name: "Divizyon Günlüğü", startsOn: "2026-09-01", endsOn: "2026-09-14" }];
const VALID = { iterationId: 7, name: "Yeni Sprint", startsOn: "2026-09-15", endsOn: "2026-09-28" };

function issues(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return (result.error?.issues ?? []).map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

describe("sprintFormSchema", () => {
  it("accepts a valid sprint and trims the name", () => {
    const result = sprintFormSchema.safeParse({ ...VALID, name: "  Yeni Sprint  " });
    expect(result.success).toBe(true);
    expect(result.data?.name).toBe("Yeni Sprint");
  });

  it("requires the name, real dates and a program period", () => {
    const result = sprintFormSchema.safeParse({ iterationId: 0, name: "  ", startsOn: "", endsOn: "2026-02-30" });
    expect(issues(result)).toEqual(
      expect.arrayContaining([
        { path: "iterationId", message: SPRINT_MESSAGES.iterationRequired },
        { path: "name", message: SPRINT_MESSAGES.nameRequired },
        { path: "startsOn", message: SPRINT_MESSAGES.startRequired },
        { path: "endsOn", message: SPRINT_MESSAGES.endRequired },
      ]),
    );
  });

  it("rejects an end before the start but allows a one-day sprint", () => {
    expect(issues(sprintFormSchema.safeParse({ ...VALID, endsOn: "2026-09-14" }))).toEqual([
      { path: "endsOn", message: SPRINT_MESSAGES.endBeforeStart },
    ]);
    expect(sprintFormSchema.safeParse({ ...VALID, endsOn: VALID.startsOn }).success).toBe(true);
  });
});

describe("sprintFormSchemaFor", () => {
  const schema = sprintFormSchemaFor({ iteration: ITERATION, sprints: EXISTING });

  it("accepts a sprint inside the program period that touches no other sprint", () => {
    expect(schema.safeParse(VALID).success).toBe(true);
  });

  it("rejects dates outside the program period", () => {
    expect(issues(schema.safeParse({ ...VALID, startsOn: "2026-08-31" }))).toEqual([
      { path: "startsOn", message: SPRINT_MESSAGES.outsideIteration },
    ]);
    expect(issues(schema.safeParse({ ...VALID, endsOn: "2027-02-01" }))).toEqual([
      { path: "startsOn", message: SPRINT_MESSAGES.outsideIteration },
    ]);
  });

  it("rejects a sprint that shares a day with another one", () => {
    expect(issues(schema.safeParse({ ...VALID, startsOn: "2026-09-14" }))).toEqual([
      { path: "startsOn", message: SPRINT_MESSAGES.overlap },
    ]);
  });

  it("rejects a name already used in the program period, ignoring case", () => {
    expect(issues(schema.safeParse({ ...VALID, name: "divizyon günlüğü" }))).toEqual([
      { path: "name", message: SPRINT_MESSAGES.duplicateName },
    ]);
  });

  it("rejects another program period's id", () => {
    expect(issues(schema.safeParse({ ...VALID, iterationId: 8 }))).toEqual([
      { path: "iterationId", message: SPRINT_MESSAGES.iterationNotFound },
    ]);
  });
});

describe("rangesOverlap", () => {
  it("counts both ends as days", () => {
    const a = { startsOn: "2026-09-01", endsOn: "2026-09-14" };
    expect(rangesOverlap(a, { startsOn: "2026-09-14", endsOn: "2026-09-20" })).toBe(true);
    expect(rangesOverlap(a, { startsOn: "2026-09-15", endsOn: "2026-09-20" })).toBe(false);
    expect(rangesOverlap(a, { startsOn: "2026-08-01", endsOn: "2026-12-01" })).toBe(true);
  });
});
