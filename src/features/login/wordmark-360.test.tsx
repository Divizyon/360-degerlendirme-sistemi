import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Wordmark360 } from "./wordmark-360";

describe("Wordmark360", () => {
  it("renders accessible code-based wordmark with token colors and no raster image", () => {
    const html = renderToStaticMarkup(<Wordmark360 />);

    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="360° Değerlendirme"');
    expect(html).toContain("text-[var(--text-primary)]");
    expect(html).toContain("var(--accent-default)");
    expect(html).not.toContain("<img");
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("includes animated amber accent pieces on 0, degree ring, ğ breve, n feet, and i dot", () => {
    const html = renderToStaticMarkup(<Wordmark360 />);

    expect(html).toContain('data-wordmark-accent="zero"');
    expect(html).toContain("wordmark-zero-slice");
    expect(html).toContain('data-wordmark-accent="degree"');
    expect(html).toContain('data-wordmark-accent="g-breve"');
    expect(html).toContain('data-wordmark-accent="n"');
    expect(html).toContain("wordmark-n-feet");
    expect(html).toContain('data-wordmark-accent="i-dot"');
    expect(html).toContain("wordmark-accent-pulse");
  });

  it("hides the second word below lg by default, shows it always with subtitle=\"always\" (side menu)", () => {
    const html = renderToStaticMarkup(<Wordmark360 />);

    expect(html).toContain('data-wordmark-subtitle=""');
    expect(html).toContain("ml-[0.34em] items-baseline hidden lg:inline-flex");
    const always = renderToStaticMarkup(<Wordmark360 subtitle="always" />);
    expect(always).toContain("ml-[0.34em] items-baseline inline-flex");
    expect(always).not.toContain("lg:inline-flex");
  });

  it("is large enough for the top bar (REV15: ~30–34px)", () => {
    const html = renderToStaticMarkup(<Wordmark360 />);

    expect(html).toContain("text-[28px]");
    expect(html).toContain("lg:text-[32px]");
    expect(html).not.toContain("text-[21px]");
  });

  it("fills the letters like a lava lamp: drifting amber blobs that never pause (REV15)", () => {
    const html = renderToStaticMarkup(<Wordmark360 />);
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

    expect(html).toContain("wordmark-lava");
    expect(css).toMatch(/\.wordmark-lava\s*\{[\s\S]*?background-clip:\s*text/);
    for (const blob of ["wordmark-lava-1 7s", "wordmark-lava-2 11s", "wordmark-lava-3 13s", "wordmark-lava-4 17s"]) {
      expect(css).toContain(`${blob} ease-in-out infinite alternate`);
    }
    // No hold in the zero slice either.
    expect(css).toContain("wordmark-zero-sweep 9s linear infinite");
  });

  it("respects prefers-reduced-motion for wordmark animations in globals.css", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

    expect(css).toContain("@keyframes wordmark-zero-sweep");
    expect(css).toContain("@keyframes wordmark-accent-pulse");
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.wordmark-lava,[\s\S]*?\.wordmark-zero-slice[\s\S]*?animation:\s*none\s*!important/,
    );
  });
});
