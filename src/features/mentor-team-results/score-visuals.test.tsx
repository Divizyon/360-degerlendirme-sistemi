import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ScoreBar, scorePercent } from "./score-visuals";

describe("scorePercent", () => {
  it("1–5 ölçeğinde puanı yüzdeye çevirir ve aralık dışını kırpar", () => {
    expect(scorePercent(2.5)).toBe(50);
    expect(scorePercent(7)).toBe(100);
    expect(scorePercent(-1)).toBe(0);
  });
});

describe("ScoreBar", () => {
  it("puan yoksa çubuk çizmez ve — yazar", () => {
    const html = renderToStaticMarkup(<ScoreBar label="İletişim" score={null} />);
    expect(html).toContain("—");
    expect(html).not.toContain("width:");
  });

  it("puan varsa çubuk genişliği ve değer yazar", () => {
    const html = renderToStaticMarkup(<ScoreBar label="İletişim" score={4} />);
    expect(html).toContain("width:80%");
    expect(html).toContain("4,0");
  });
});
