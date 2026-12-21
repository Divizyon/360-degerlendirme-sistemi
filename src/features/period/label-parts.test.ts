import { describe, expect, it } from "vitest";

import { joinLabelParts } from "./label-parts";

describe("joinLabelParts", () => {
  it("writes a sprint named after its squad once", () => {
    expect(joinLabelParts(["Program İzleme", "Program İzleme", "3. değerlendirme"])).toBe(
      "Program İzleme · 3. değerlendirme",
    );
    expect(joinLabelParts(["program izleme", "Program İzleme"])).toBe("program izleme");
  });

  it("keeps different parts and drops empty and placeholder ones", () => {
    expect(joinLabelParts(["Sprint 2", "Marketplace", null])).toBe("Sprint 2 · Marketplace");
    expect(joinLabelParts(["—", "Marketplace", "", undefined, " 2. değerlendirme "])).toBe(
      "Marketplace · 2. değerlendirme",
    );
    expect(joinLabelParts([])).toBe("");
  });
});
