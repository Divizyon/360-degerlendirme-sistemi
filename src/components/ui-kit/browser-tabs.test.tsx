import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BrowserTabs } from "./browser-tabs";

const TABS = ["a", "b", "c", "d", "e"].map((key) => ({ key, label: key.toUpperCase(), href: `?sekme=${key}` }));

describe("BrowserTabs (Efe 23 Ara: Chrome-like tabs joined to the panel)", () => {
  it("marks the chosen tab, joins it to the panel and keeps the links", () => {
    const html = renderToStaticMarkup(
      <BrowserTabs label="Dönem bölümleri" tabs={TABS} current="c">
        <p>İçerik</p>
      </BrowserTabs>,
    );
    expect(html).toContain('aria-label="Dönem bölümleri"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/<a aria-current="page" data-browser-tab="active" class="[^"]*rounded-t-\[11px\][^"]*border-b-0[^"]*bg-\[var\(--bg-surface\)\][^"]*" href="\?sekme=c">/);
    // The content sits in the panel right under the tabs; the strip overlaps its top line.
    expect(html).toMatch(/<nav[^>]*class="[^"]*-mb-px/);
    expect(html).toMatch(/data-browser-tab-panel="" class="[^"]*bg-\[var\(--bg-surface\)\][^"]*"><p>İçerik<\/p>/);
    for (const tab of TABS) expect(html).toContain(`href="${tab.href}"`);
  });

  it("curves outwards into the panel; the first tab runs straight down the panel's left edge", () => {
    const render = (current: string) =>
      renderToStaticMarkup(
        <BrowserTabs label="x" tabs={TABS} current={current}>
          <p />
        </BrowserTabs>,
      );
    expect(render("c").match(/data-browser-tab-curve="[a-z]+"/g)).toEqual(['data-browser-tab-curve="left"', 'data-browser-tab-curve="right"']);
    expect(render("c")).not.toContain("rounded-tl-none");
    expect(render("a").match(/data-browser-tab-curve="[a-z]+"/g)).toEqual(['data-browser-tab-curve="right"']);
    expect(render("a")).toContain("rounded-tl-none");
  });

  it("puts separators between the other tabs, none next to the chosen one", () => {
    const html = renderToStaticMarkup(
      <BrowserTabs label="x" tabs={TABS} current="c">
        <p />
      </BrowserTabs>,
    );
    // Gaps: a|b, b|c (next to chosen: no), c|d (chosen: no), d|e → 2 separators.
    expect(html.match(/data-browser-tab-separator=""/g)).toHaveLength(2);
  });
});
