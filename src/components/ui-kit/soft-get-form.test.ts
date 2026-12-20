import { describe, expect, it } from "vitest";

import { softGetQuery } from "./soft-get-form";

describe("softGetQuery (rev29)", () => {
  it("keeps filled fields in order, repeated names included", () => {
    const data = new FormData();
    data.append("donem", "p1");
    data.append("donem", "p2");
    data.append("iliski", "self");
    expect(softGetQuery(data)).toBe("donem=p1&donem=p2&iliski=self");
  });

  it("drops empty values, so 'Tümü' removes the filter", () => {
    const data = new FormData();
    data.append("ara", "");
    data.append("durum", "active");
    expect(softGetQuery(data)).toBe("durum=active");
  });

  it("encodes Turkish text", () => {
    const data = new FormData();
    data.append("ara", "çalışma");
    expect(softGetQuery(data)).toBe(`ara=${encodeURIComponent("çalışma").replace(/%20/g, "+")}`);
  });
});
