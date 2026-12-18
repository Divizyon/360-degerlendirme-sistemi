import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChangeBars, formatSignedOne } from "./change-bars";
import { changeTint, Heatmap, scoreTint } from "./heatmap";
import { Radar, radarPoint } from "./radar";
import { ScoreBar } from "./score-bar";

describe("formatSignedOne", () => {
  it("işaretli bir ondalık yazar", () => {
    expect(formatSignedOne(0.44)).toBe("+0,4");
    expect(formatSignedOne(-0.26)).toBe("−0,3");
    expect(formatSignedOne(0)).toBe("0,0");
  });
});

describe("radarPoint", () => {
  it("ilk ekseni yukarı, tam puanı yarıçapa koyar", () => {
    const p = radarPoint(0, 4, 5, 100, 150, 150);
    expect(p.x).toBeCloseTo(150);
    expect(p.y).toBeCloseTo(50);
    expect(radarPoint(1, 4, 0, 100, 150, 150)).toEqual({ x: 150, y: 150 });
  });

  it("3 eksenden azsa çizmez", () => {
    expect(renderToStaticMarkup(<Radar axes={["a", "b"]} series={[]} label="x" />)).toBe("");
  });
});

describe("tints", () => {
  it("boş değeri nötr, artışı yeşil, düşüşü kırmızı boyar", () => {
    expect(changeTint(null)).toBe("var(--bg-card)");
    expect(changeTint(0.3)).toContain("--status-success-fg");
    expect(changeTint(-0.3)).toContain("--status-error-fg");
    expect(scoreTint(null)).toBe("var(--bg-card)");
    expect(scoreTint(4)).toContain("--accent-default");
  });
});

describe("bileşenler", () => {
  it("ScoreBar puansızda — yazar, çubuk çizmez", () => {
    const html = renderToStaticMarkup(<ScoreBar label="İletişim" score={null} />);
    expect(html).toContain("—");
    expect(html).not.toContain("width:");
  });

  it("ChangeBars farkı olmayanı atlar", () => {
    const html = renderToStaticMarkup(
      <ChangeBars items={[{ label: "A", difference: 0.5 }, { label: "B", difference: null }]} />,
    );
    expect(html).toContain("+0,5");
    expect(html).not.toContain(">B<");
  });

  it("Heatmap tablo olarak çizer", () => {
    const html = renderToStaticMarkup(
      <Heatmap caption="t" columns={["X"]} rows={[{ key: "r", label: "Satır", cells: [{ text: "+0,2", background: "red" }] }]} />,
    );
    expect(html).toContain("<table");
    expect(html).toContain("+0,2");
  });
});
