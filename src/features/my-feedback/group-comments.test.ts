import { describe, expect, it } from "vitest";

import { groupIdenticalComments } from "./group-comments";

describe("groupIdenticalComments", () => {
  it("aynı metin, tür ve yetkinliği tek kayıtta sayar; ilk görünme sırası korunur", () => {
    const grouped = groupIdenticalComments([
      { text: "Açık iletişim.", kind: "strength", competencyName: "İletişim" },
      { text: "Daha sık birebir.", kind: "improvement", competencyName: null },
      { text: "Açık iletişim. ", kind: "strength", competencyName: "İletişim" },
      { text: "Açık iletişim.", kind: "strength", competencyName: "İletişim" },
    ]);
    expect(grouped).toEqual([
      {
        text: "Açık iletişim.",
        kind: "strength",
        competencyName: "İletişim",
        count: 3,
      },
      {
        text: "Daha sık birebir.",
        kind: "improvement",
        competencyName: null,
        count: 1,
      },
    ]);
  });

  it("aynı metin farklı tür ya da yetkinlikteyse ayrı kalır (bilgi kaybolmaz)", () => {
    const grouped = groupIdenticalComments([
      { text: "Aynı.", kind: "strength", competencyName: "A" },
      { text: "Aynı.", kind: "improvement", competencyName: "A" },
      { text: "Aynı.", kind: "strength", competencyName: "B" },
      { text: "Aynı.", kind: "strength" },
    ]);
    expect(grouped).toHaveLength(4);
    expect(grouped.every((comment) => comment.count === 1)).toBe(true);
  });
});
