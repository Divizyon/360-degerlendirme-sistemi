import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Badge } from "@/components/ui/badge";

// globals.css writes the warning badge's text in --text-primary by looking for the badge's own class.
// If components/ui/badge.tsx changes that class or its markup, this fails instead of the contrast.
describe("warning badge contrast", () => {
  it("still has the class and the last span that globals.css selects", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toContain('[data-slot="badge"][class*="text-[var(--status-warning-fg)]"] > span:last-child');
    const html = renderToStaticMarkup(<Badge variant="warning">Hesaplanamadı</Badge>);
    expect(html).toMatch(/^<span data-slot="badge" class="[^"]*text-\[var\(--status-warning-fg\)\]/);
    expect(html).toMatch(/<span>Hesaplanamadı<\/span><\/span>$/);
    expect(renderToStaticMarkup(<Badge variant="error">Hata</Badge>)).not.toContain("status-warning-fg");
  });
});
