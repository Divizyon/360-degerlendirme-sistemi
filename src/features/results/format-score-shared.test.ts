import { describe, expect, it } from "vitest";

import { formatScore } from "./calculate-results";

// Every score display rounds through formatScore (half up, 1 decimal); raw toFixed(1) could round a
// binary-edge value down (0.15 -> "0,1").
describe("formatScore", () => {
  it("rounds half up at one decimal, also at binary edges", () => {
    expect(formatScore(0.15)).toBe("0,2");
    expect(formatScore(2.525)).toBe("2,5");
    expect(formatScore(2.55)).toBe("2,6");
    expect(formatScore(2.75)).toBe("2,8");
    expect(formatScore(4)).toBe("4,0");
  });
});
