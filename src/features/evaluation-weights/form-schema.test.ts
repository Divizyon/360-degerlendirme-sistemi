import { describe, expect, it } from "vitest";

import {
  parsePercent,
  toFormValues,
  toWeightsInput,
  weightFormSchema,
  type WeightFormValues,
} from "./form-schema";

function form(entries: Record<string, string>): WeightFormValues {
  const values = toFormValues();
  for (const row of values.rows) {
    const weight = entries[row.evaluationType];
    if (weight !== undefined) {
      row.included = true;
      row.weight = weight;
    }
  }
  return values;
}

function issues(values: WeightFormValues) {
  const result = weightFormSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => [issue.path.join("."), issue.message]);
}

describe("parsePercent", () => {
  it.each([
    ["40", 40],
    ["33,3", 33.3],
    [" 25.5 ", 25.5],
  ])("reads %j as %s", (text, value) => {
    expect(parsePercent(text)).toBe(value);
  });

  it.each(["", "  ", "kırk"])("returns NaN for %j", (text) => {
    expect(parsePercent(text)).toBeNaN();
  });
});

describe("toFormValues", () => {
  it("lists all six types, unchecked, when nothing is saved", () => {
    const { rows } = toFormValues();
    expect(rows).toHaveLength(6);
    expect(rows.every((row) => !row.included && row.weight === "")).toBe(true);
  });

  it("checks saved types and shows their weight with a Turkish comma", () => {
    const { rows } = toFormValues([
      { evaluationType: "teammate", weight: 66.7 },
      { evaluationType: "mentor", weight: 33.3 },
    ]);
    expect(rows.filter((row) => row.included)).toEqual([
      { evaluationType: "teammate", included: true, weight: "66,7" },
      { evaluationType: "mentor", included: true, weight: "33,3" },
    ]);
  });
});

describe("toWeightsInput", () => {
  it("sends only the included types (AC3)", () => {
    const values = form({ teammate: "60", mentor: "40" });
    values.rows.find((row) => row.evaluationType === "self")!.weight = "10"; // typed but not included
    expect(toWeightsInput(values.rows)).toEqual({
      weights: [
        { evaluationType: "teammate", weight: 60 },
        { evaluationType: "mentor", weight: 40 },
      ],
    });
  });
});

describe("weightFormSchema", () => {
  it("accepts included types that add up to 100 (AC5)", () => {
    expect(issues(form({ teammate: "50", mentor: "30", baseline_inventory: "20" }))).toEqual([]);
  });

  it("puts a wrong weight on its own row", () => {
    // teammate is row 1, mentor is row 2 (order of EVALUATION_TYPES).
    expect(issues(form({ teammate: "100", mentor: "" }))).toContainEqual([
      "rows.2.weight",
      "Ağırlık 0'dan büyük, en fazla 100 olmalıdır.",
    ]);
  });

  it("puts a type that cannot be chosen yet on its checkbox", () => {
    // technical is row 5 (order of EVALUATION_TYPES).
    expect(issues(form({ self: "85", technical: "15" }))).toContainEqual([
      "rows.5.included",
      "Bu türün puanı henüz sisteme girilemiyor; genel puana dahil edilemez. Seçimi kaldırın.",
    ]);
  });

  it("shows a wrong total for the whole list", () => {
    expect(issues(form({ teammate: "60", mentor: "30" }))).toEqual([
      ["rows", "Ağırlıkların toplamı %100 olmalıdır (şu an %90)."],
    ]);
  });

  it("asks for at least one type", () => {
    expect(issues(toFormValues())).toEqual([["rows", "En az bir değerlendirme türü seçin."]]);
  });
});
