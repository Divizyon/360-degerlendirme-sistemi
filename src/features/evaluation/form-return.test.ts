import { describe, expect, it } from "vitest";

import {
  BACK_TO_GIVEN_LABEL,
  evaluationFormHref,
  GIVEN_FEEDBACK_PATH,
  readFormReturnPath,
  resolveFormReturn,
  TASKS_RETURN,
} from "./form-return";

const FILTERED = "/geri-bildirimler?gorunum=verilen&durum=draft&ara=%C4%B0rem+Kara";

describe("readFormReturnPath", () => {
  it("survives the round trip with the period and filters", () => {
    const href = evaluationFormHref("a1", FILTERED);
    const query = new URL(href, "http://localhost").searchParams;
    expect(href.startsWith("/degerlendirmeler/a1?geri=")).toBe(true);
    expect(readFormReturnPath(query.get("geri") ?? undefined)).toBe(FILTERED);
  });

  it.each([
    undefined,
    "",
    "https://example.com/geri-bildirimler?gorunum=verilen",
    "//example.com?gorunum=verilen",
    "/geri-bildirimler",
    "/geri-bildirimler?gorunum=gelen",
    "/geri-bildirimler/../x?gorunum=verilen",
    "/donemler?gorunum=verilen",
    "javascript:alert(1)",
  ])("ignores any other address: %s", (raw) => {
    expect(readFormReturnPath(raw)).toBeNull();
  });
});

describe("resolveFormReturn", () => {
  it("goes back to the list the form was opened from", () => {
    expect(resolveFormReturn(FILTERED, "mentor")).toEqual({ href: FILTERED, label: BACK_TO_GIVEN_LABEL });
    expect(resolveFormReturn(null, "mentor")).toEqual(TASKS_RETURN);
    expect(resolveFormReturn(null, "katilimci")).toEqual(TASKS_RETURN);
    expect(resolveFormReturn(null, null)).toEqual(TASKS_RETURN);
  });

  it("never sends the program team to Değerlendirmelerim", () => {
    expect(resolveFormReturn(null, "program_ekibi")).toEqual({ href: GIVEN_FEEDBACK_PATH, label: BACK_TO_GIVEN_LABEL });
  });
});
