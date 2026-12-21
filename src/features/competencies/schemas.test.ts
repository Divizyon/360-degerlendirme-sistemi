import { describe, expect, it } from "vitest";

import { competencyFilterQuery, competencyFormSchema, parseCompetencyFilter } from "./schemas";

describe("parseCompetencyFilter / competencyFilterQuery", () => {
  it("defaults to active and no text; unknown values fall back", () => {
    expect(parseCompetencyFilter({})).toEqual({ query: "", status: "active" });
    expect(parseCompetencyFilter({ durum: "bilinmiyor", q: ["a", "b"] })).toEqual({ query: "", status: "active" });
  });

  it("reads and writes the Turkish parameters", () => {
    const filter = parseCompetencyFilter({ q: " ileti ", durum: "pasif" });
    expect(filter).toEqual({ query: "ileti", status: "inactive" });
    expect(competencyFilterQuery(filter)).toBe("?q=ileti&durum=pasif");
    expect(competencyFilterQuery({ query: "", status: "all" })).toBe("?durum=tumu");
    expect(competencyFilterQuery({ query: "", status: "active" })).toBe("");
  });
});

describe("competencyFormSchema", () => {
  it("accepts a valid competency and trims text", () => {
    const parsed = competencyFormSchema.parse({ name: " Liderlik ", type: "domain_specific", description: " a ", isActive: false });
    expect(parsed).toEqual({ name: "Liderlik", type: "domain_specific", description: "a", isActive: false });
  });

  it("rejects an empty name, a missing type and a too long name", () => {
    expect(competencyFormSchema.safeParse({ name: " ", type: "common", description: "", isActive: true }).success).toBe(false);
    expect(competencyFormSchema.safeParse({ name: "A", type: "", description: "", isActive: true }).success).toBe(false);
    expect(
      competencyFormSchema.safeParse({ name: "a".repeat(121), type: "common", description: "", isActive: true }).success,
    ).toBe(false);
  });
});
