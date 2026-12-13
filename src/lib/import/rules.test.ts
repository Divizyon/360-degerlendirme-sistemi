import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  competencyName,
  issueProblem,
  participantEmail,
  rowProblem,
  score,
} from "./rules";

const participants = [
  { id: "p-ayse", email: "ayse@ornek.com" },
  { id: "p-mehmet", email: "Mehmet@Ornek.com" },
];

const competencies = [
  { id: "c-iletisim", name: "İletişim" },
  { id: "c-takim", name: "Takım çalışması" },
];

function messages(schema: z.ZodType, input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe("participantEmail", () => {
  const schema = participantEmail(participants);

  it("returns the participant id for a known email", () => {
    expect(schema.parse("ayse@ornek.com")).toBe("p-ayse");
  });

  it("ignores letter case and surrounding spaces on both sides", () => {
    expect(schema.parse("  AYSE@ornek.com ")).toBe("p-ayse");
    // Sistemdeki kayıt büyük harfli olsa da eşleşir.
    expect(schema.parse("mehmet@ornek.com")).toBe("p-mehmet");
  });

  it.each([undefined, "", "   "])("reports a missing value (%s)", (input) => {
    expect(messages(schema, input)).toEqual(["E-posta zorunludur."]);
  });

  it("reports a malformed email as a format problem", () => {
    expect(messages(schema, "ayse-ornek.com")).toEqual([
      "E-posta geçerli bir e-posta adresi değil (girilen: ayse-ornek.com).",
    ]);
  });

  it("reports a well-formed but unknown email as unmatched", () => {
    expect(messages(schema, "zeynep@yanlis.com")).toEqual([
      "Bu e-postayla bir katılımcı bulunamadı (girilen: zeynep@yanlis.com).",
    ]);
  });

  it("uses the given column label in messages", () => {
    const rater = participantEmail(participants, "Değerlendiren e-postası");
    expect(messages(rater, undefined)).toEqual(["Değerlendiren e-postası zorunludur."]);
  });
});

describe("competencyName", () => {
  const schema = competencyName(competencies);

  it("returns the competency id for a known name", () => {
    expect(schema.parse("İletişim")).toBe("c-iletisim");
  });

  it("ignores letter case and spaces, using Turkish letters", () => {
    expect(schema.parse(" iletişim ")).toBe("c-iletisim");
    expect(schema.parse("TAKIM ÇALIŞMASI")).toBe("c-takim");
  });

  it.each([undefined, "", "  "])("reports a missing value (%s)", (input) => {
    expect(messages(schema, input)).toEqual(["Yetkinlik zorunludur."]);
  });

  it("reports an unknown competency", () => {
    expect(messages(schema, "Liderlikk")).toEqual(["'Liderlikk' adında bir yetkinlik yok."]);
  });
});

describe("score", () => {
  const schema = score();

  it.each([
    ["1", 1],
    ["3", 3],
    ["5", 5],
    [" 4 ", 4],
  ])("accepts %s as %s", (input, expected) => {
    expect(schema.parse(input)).toBe(expected);
  });

  it.each(["Değerlendiremiyorum", "değerlendiremiyorum", " DEĞERLENDİREMİYORUM "])(
    "accepts 'cannot evaluate' written as %s",
    (input) => {
      expect(schema.parse(input)).toBe("cannotEvaluate");
    }
  );

  it.each(["0", "6", "7", "-1", "2.5", "2,5"])("reports %s as out of scale", (input) => {
    expect(messages(schema, input)).toEqual([
      `Puan 1 ile 5 arasında tam sayı olmalıdır (girilen: ${input}).`,
    ]);
  });

  it.each(["dört", "4 puan", "abc"])("reports non-numeric %s as a format problem", (input) => {
    expect(messages(schema, input)).toEqual([
      `Puan bir sayı ya da "Değerlendiremiyorum" olmalıdır (girilen: ${input}).`,
    ]);
  });

  it.each([undefined, "", "  "])("reports a missing value (%s)", (input) => {
    expect(messages(schema, input)).toEqual(["Puan zorunludur."]);
  });

  it("uses the given column label in messages", () => {
    expect(messages(score("Soru 3"), "9")).toEqual([
      "Soru 3 1 ile 5 arasında tam sayı olmalıdır (girilen: 9).",
    ]);
  });
});

describe("rules inside a row schema", () => {
  const rowSchema = z.object({
    email: participantEmail(participants),
    competency: competencyName(competencies),
    score: score(),
    comment: z.string().optional(),
  });

  it("turns a valid row into ids and a number", () => {
    expect(
      rowSchema.parse({ email: "ayse@ornek.com", competency: "İletişim", score: "4" })
    ).toEqual({ email: "p-ayse", competency: "c-iletisim", score: 4 });
  });

  it("reports every problem in the row with its column", () => {
    const result = rowSchema.safeParse({
      email: "zeynep@yanlis.com",
      competency: "Liderlikk",
      score: "7",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((i) => [i.path[0], i.message])).toEqual([
        ["email", "Bu e-postayla bir katılımcı bulunamadı (girilen: zeynep@yanlis.com)."],
        ["competency", "'Liderlikk' adında bir yetkinlik yok."],
        ["score", "Puan 1 ile 5 arasında tam sayı olmalıdır (girilen: 7)."],
      ]);
    }
  });
});

describe("problem type of an issue", () => {
  function problems(schema: z.ZodType, input: unknown) {
    const result = schema.safeParse(input);
    return result.success ? [] : result.error.issues.map(issueProblem);
  }

  it("marks an unknown participant as unmatched", () => {
    expect(problems(participantEmail(participants), "zeynep@ornek.com")).toEqual(["unmatched"]);
  });

  it("marks an unknown competency as unmatched", () => {
    expect(problems(competencyName(competencies), "Liderlikk")).toEqual(["unmatched"]);
  });

  it.each([
    ["a badly written e-mail", participantEmail(participants), "ayse-ornek.com"],
    ["an empty e-mail", participantEmail(participants), undefined],
    ["an empty competency", competencyName(competencies), "  "],
    ["a score that is not a number", score(), "çok iyi"],
    ["a score out of range", score(), "7"],
    ["an empty score", score(), undefined],
  ])("marks %s as invalid", (_case, schema, input) => {
    expect(problems(schema, input)).toEqual(["invalid"]);
  });

  it("marks problems from other schemas as invalid", () => {
    expect(problems(z.object({ note: z.string() }), {})).toEqual(["invalid"]);
  });
});

describe("rowProblem", () => {
  const rowSchema = z.object({
    email: participantEmail(participants),
    competency: competencyName(competencies),
    score: score(),
  });

  function problemOf(input: unknown) {
    const result = rowSchema.safeParse(input);
    return result.success ? null : rowProblem(result.error.issues);
  }

  it("is unmatched when only matching failed", () => {
    expect(
      problemOf({ email: "zeynep@ornek.com", competency: "Liderlikk", score: "4" })
    ).toBe("unmatched");
  });

  it("is invalid when any value is invalid, even if matching also failed", () => {
    // Fixing the match would not save the row: the score is still wrong.
    expect(
      problemOf({ email: "zeynep@ornek.com", competency: "İletişim", score: "7" })
    ).toBe("invalid");
  });

  it("is invalid for an empty issue list", () => {
    expect(rowProblem([])).toBe("invalid");
  });
});
