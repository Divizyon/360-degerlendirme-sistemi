import { describe, expect, it } from "vitest";

import { sanitizeNextPath } from "./next-path";

describe("sanitizeNextPath", () => {
  it("falls back to / when value is missing or blank", () => {
    expect(sanitizeNextPath(undefined)).toBe("/");
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath("")).toBe("/");
    expect(sanitizeNextPath("   ")).toBe("/");
  });

  it("allows internal paths with query strings and hashes", () => {
    expect(sanitizeNextPath("/donemler")).toBe("/donemler");
    expect(sanitizeNextPath("/donemler?durum=acik&sayfa=2")).toBe(
      "/donemler?durum=acik&sayfa=2",
    );
    expect(sanitizeNextPath("/sonuclarim#ozet")).toBe("/sonuclarim#ozet");
    expect(sanitizeNextPath(["/ilerleme", "/donemler"])).toBe("/ilerleme");
  });

  it("rejects protocol-relative and external URLs", () => {
    expect(sanitizeNextPath("//evil.com")).toBe("/");
    expect(sanitizeNextPath("///evil.com/donemler")).toBe("/");
    expect(sanitizeNextPath("http://evil.com")).toBe("/");
    expect(sanitizeNextPath("https://evil.com/donemler")).toBe("/");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeNextPath("donemler")).toBe("/");
  });

  it("rejects dot segments that normalize to a protocol-relative URL", () => {
    expect(sanitizeNextPath("/..//evil.com")).toBe("/");
    expect(sanitizeNextPath("/.//evil.com")).toBe("/");
    expect(sanitizeNextPath("/a/..//evil.com")).toBe("/");
    expect(sanitizeNextPath("/a/../donemler")).toBe("/donemler");
  });

  it("rejects backslashes and control characters", () => {
    expect(sanitizeNextPath("/\\evil.com")).toBe("/");
    expect(sanitizeNextPath("/donemler\r\nSet-Cookie: a=b")).toBe("/");
    expect(sanitizeNextPath("/donemler\0")).toBe("/");
  });

  it("prevents redirect loops back to /giris", () => {
    expect(sanitizeNextPath("/giris")).toBe("/");
    expect(sanitizeNextPath("/giris?next=/donemler")).toBe("/");
    expect(sanitizeNextPath("/giris/alt")).toBe("/");
  });
});
