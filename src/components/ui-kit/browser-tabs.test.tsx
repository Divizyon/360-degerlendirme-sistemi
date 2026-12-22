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
    expect(html).toMatch(/<a aria-current="page" data-browser-tab="active" class="[^"]*rounded-t-lg[^"]*border-b-0[^"]*bg-\[var\(--bg-surface\)\][^"]*" href="\?sekme=c">/);
    // The content sits in the panel right under the tabs; the panel has no top border (the strip draws it).
    expect(html).toMatch(/data-browser-tab-panel="" class="[^"]*border-t-0[^"]*bg-\[var\(--bg-surface\)\][^"]*"><p>İçerik<\/p>/);
    for (const tab of TABS) expect(html).toContain(`href="${tab.href}"`);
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
