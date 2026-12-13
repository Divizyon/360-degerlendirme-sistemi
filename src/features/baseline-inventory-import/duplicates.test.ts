import { describe, expect, it } from "vitest";

import { resolveDuplicates } from "./duplicates";

function row(rowNumber: number, participantId: string) {
  return { rowNumber, data: { participantId, scores: {}, choices: {}, texts: {} } };
}

describe("resolveDuplicates", () => {
  it("creates new participants and keeps only the first row of a repeated one", () => {
    const result = resolveDuplicates([row(2, "a"), row(3, "b"), row(4, "a")], [], "skip");

    expect(result.rows.map((r) => [r.rowNumber, r.action])).toEqual([
      [2, "create"],
      [3, "create"],
    ]);
    expect(result.warnings).toEqual([
      expect.objectContaining({ rowNumber: 4, message: "Bu katılımcı 2. satırda da var; satır atlandı." }),
    ]);
  });

  it("marks existing participants as update when the team chose update", () => {
    const result = resolveDuplicates([row(2, "a"), row(3, "b")], ["a"], "update");

    expect(result.rows.map((r) => [r.rowNumber, r.action])).toEqual([
      [2, "update"],
      [3, "create"],
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("skips existing participants with a warning when the team chose skip", () => {
    const result = resolveDuplicates([row(2, "a"), row(3, "b")], ["a"], "skip");

    expect(result.rows.map((r) => r.rowNumber)).toEqual([3]);
    expect(result.warnings).toEqual([
      expect.objectContaining({ rowNumber: 2, column: "E-posta", severity: "warning" }),
    ]);
  });
});
