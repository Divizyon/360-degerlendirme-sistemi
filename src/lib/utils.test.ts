import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("joins valid class names and filters out falsy values", () => {
    expect(cn("px-4", false, null, undefined, "py-2")).toBe("KASITLI-HATA");
  });

  it("returns empty string when no truthy classes are given", () => {
    expect(cn(undefined, false, null)).toBe("");
  });
});
