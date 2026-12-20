import { describe, expect, it } from "vitest";

import { isCalendarDay, ITERATION_MESSAGES, iterationFormSchema } from "./schemas";

const VALID = { name: " Güz 2026 Dönemi ", startsOn: "2026-09-14", endsOn: "2027-01-22", sprints: [] };

function messages(input: unknown): Record<string, string[]> {
  const result = iterationFormSchema.safeParse(input);
  if (result.success) return {};
  const out: Record<string, string[]> = {};
  for (const issue of result.error.issues) (out[issue.path.join(".")] ??= []).push(issue.message);
  return out;
}

describe("isCalendarDay", () => {
  it("accepts real days and rejects impossible or badly written ones", () => {
    expect(isCalendarDay("2026-02-28")).toBe(true);
    expect(isCalendarDay("2026-02-30")).toBe(false);
    expect(isCalendarDay("14.09.2026")).toBe(false);
    expect(isCalendarDay("")).toBe(false);
  });
});

describe("iterationFormSchema", () => {
  it("accepts a semester without sprints and trims the name", () => {
    const result = iterationFormSchema.safeParse(VALID);
    expect(result.success && result.data.name).toBe("Güz 2026 Dönemi");
  });

  it("requires name and both dates", () => {
    expect(messages({ name: " ", startsOn: "", endsOn: "", sprints: [] })).toEqual({
      name: [ITERATION_MESSAGES.nameRequired],
      startsOn: [ITERATION_MESSAGES.startRequired],
      endsOn: [ITERATION_MESSAGES.endRequired],
    });
  });

  it("rejects an end before the start, allows the same day (table check ends_on >= starts_on)", () => {
    expect(messages({ ...VALID, endsOn: "2026-09-13" })).toEqual({
      endsOn: [ITERATION_MESSAGES.endBeforeStart],
    });
    expect(iterationFormSchema.safeParse({ ...VALID, endsOn: VALID.startsOn }).success).toBe(true);
  });

  it("checks sprint rows: name, order of dates, inside the semester, no duplicate names", () => {
    const result = messages({
      ...VALID,
      sprints: [
        { name: "Sprint 1", startsOn: "2026-09-14", endsOn: "2026-09-27" },
        { name: "sprint 1", startsOn: "2026-09-28", endsOn: "2026-10-11" },
        { name: "", startsOn: "2026-10-12", endsOn: "2026-10-01" },
        { name: "Sprint 9", startsOn: "2027-01-18", endsOn: "2027-02-01" },
      ],
    });
    expect(result).toEqual({
      "sprints.1.name": [ITERATION_MESSAGES.duplicateSprintName],
      "sprints.2.name": [ITERATION_MESSAGES.sprintNameRequired],
      "sprints.2.endsOn": [ITERATION_MESSAGES.endBeforeStart],
      "sprints.3.startsOn": [ITERATION_MESSAGES.sprintOutsideIteration],
    });
  });
});
