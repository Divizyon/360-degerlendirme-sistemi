import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { IMPORTS_HREF, ImportsLink, RESULTS_HREF, ResultsBackLink } from "./imports-link";

describe("imports link (Efe, 22 Ara)", () => {
  it("opens the peer import page as an outline button labelled Aktarım", () => {
    const html = renderToStaticMarkup(<ImportsLink />);
    expect(IMPORTS_HREF).toBe("/aktarim/akran");
    expect(html).toContain(`href="${IMPORTS_HREF}"`);
    expect(html).toContain(">Aktarım</a>");
  });

  it("leads back from the import pages to Sonuçlar", () => {
    const html = renderToStaticMarkup(<ResultsBackLink />);
    expect(html).toContain(`href="${RESULTS_HREF}"`);
    expect(html).toContain("Sonuçlara dön");
  });
});
