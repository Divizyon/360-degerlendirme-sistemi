import { describe, expect, it } from "vitest";

import { myResultsHref, parseMyResultsView } from "./my-results-nav";

describe("my results addresses", () => {
  it("builds the address the participant overview links to", () => {
    expect(myResultsHref({ view: "yorumlar", periodId: "p1" })).toBe("/sonuclarim?donem=p1&gorunum=yorumlar");
    expect(myResultsHref({ view: "ozet" })).toBe("/sonuclarim");
    expect(myResultsHref({ view: "yorumlar", periodId: "p1", competencyId: "c1" })).toContain("yetkinlik=c1");
  });

  it("opens the summary for an unknown view", () => {
    expect(parseMyResultsView("gelisim")).toBe("gelisim");
    expect(parseMyResultsView("x")).toBe("ozet");
    expect(parseMyResultsView(["gelisim"])).toBe("ozet");
  });
});
