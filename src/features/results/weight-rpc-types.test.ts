import { describe, expect, it } from "vitest";

import { toBreakdownWeights } from "./weight-rpc-types";

describe("toBreakdownWeights", () => {
  it("maps rows to weights and reads numeric strings", () => {
    expect(
      toBreakdownWeights([
        { evaluation_type: "self", weight: "20" },
        { evaluation_type: "technical", weight: 80 },
      ]),
    ).toEqual([
      { typeId: "self", weight: 20 },
      { typeId: "technical", weight: 80 },
    ]);
  });

  it("returns an empty list for no rows and null for malformed rows", () => {
    expect(toBreakdownWeights(null)).toEqual([]);
    expect(toBreakdownWeights([{ weight: 20 }])).toBeNull();
  });
});
