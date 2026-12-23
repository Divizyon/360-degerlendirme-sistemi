import { describe, expect, it } from "vitest";

import { heatBand } from "./heat-band";

describe("heatBand", () => {
  it("gives every half point its own step", () => {
    expect([1, 1.9, 2, 2.5, 3, 3.5, 4, 4.5, 5].map(heatBand)).toEqual([1, 1, 2, 3, 4, 5, 6, 7, 7]);
  });

  it("follows the shown number", () => {
    // Shown as 3,5 and 3,4.
    expect(heatBand(3.46)).toBe(5);
    expect(heatBand(3.44)).toBe(4);
  });
});
