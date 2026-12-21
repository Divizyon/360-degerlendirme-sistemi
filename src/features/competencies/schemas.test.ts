import { describe, expect, it } from "vitest";

import {
  COMPETENCY_DESCRIPTION_MAX_LENGTH,
  COMPETENCY_NAME_MAX_LENGTH,
  competencyFormSchema,
  normalizeCompetencyName,
  setCompetencyActiveSchema,
  updateCompetencySchema,
} from "./schemas";

const VALID_ID = "11111111-1111-4111-8111-111111111111";

describe("normalizeCompetencyName", () => {
  it("trims, collapses spaces, and lowercases with Turkish locale rules", () => {
    expect(normalizeCompetencyName("  İletişim   Becerisi ")).toBe("iletişim becerisi");
    expect(normalizeCompetencyName("IŞIK")).toBe("ışık");
    expect(normalizeCompetencyName("İletişim")).toBe(normalizeCompetencyName("iletişim"));
  });
});

describe("competencyFormSchema", () => {
  it("accepts valid input and normalizes name and description whitespace", () => {
    const parsed = competencyFormSchema.safeParse({
      name: "  Takım   Çalışması ",
      type: "common",
      description: "  Ortak hedefler için uyum.  ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        name: "Takım Çalışması",
        type: "common",
        description: "Ortak hedefler için uyum.",
      });
    }
  });

  it("rejects empty name and invalid type", () => {
    const parsed = competencyFormSchema.safeParse({
      name: "   ",
      type: "invalid",
      description: "",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const messages = parsed.error.issues.map((issue) => issue.message);
      expect(messages).toContain("Yetkinlik adı zorunludur.");
      expect(messages).toContain("Yetkinlik türü seçin.");
    }
  });

  it("enforces max length for name and description", () => {
    const parsed = competencyFormSchema.safeParse({
      name: "a".repeat(COMPETENCY_NAME_MAX_LENGTH + 1),
      type: "domain_specific",
      description: "b".repeat(COMPETENCY_DESCRIPTION_MAX_LENGTH + 1),
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues).toHaveLength(2);
    }
  });
});

describe("updateCompetencySchema", () => {
  it("requires a valid uuid id", () => {
    expect(
      updateCompetencySchema.safeParse({
        id: "not-a-uuid",
        name: "İletişim",
        type: "common",
        description: "",
      }).success,
    ).toBe(false);

    expect(
      updateCompetencySchema.safeParse({
        id: VALID_ID,
        name: "İletişim",
        type: "domain_specific",
        description: "Teknik yetkinlik",
      }).success,
    ).toBe(true);
  });
});

describe("setCompetencyActiveSchema", () => {
  it("requires a valid uuid id and boolean isActive", () => {
    expect(setCompetencyActiveSchema.safeParse({ id: VALID_ID, isActive: false }).success).toBe(
      true,
    );
    expect(setCompetencyActiveSchema.safeParse({ id: "bad", isActive: true }).success).toBe(false);
    expect(setCompetencyActiveSchema.safeParse({ id: VALID_ID, isActive: "no" }).success).toBe(
      false,
    );
  });
});
