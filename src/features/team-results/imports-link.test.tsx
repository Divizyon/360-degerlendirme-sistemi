import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { IMPORTS_HREF, RESULTS_HREF, ResultsBackLink } from "./imports-link";

describe("imports link (Efe, 22 Ara)", () => {
  it("opens the peer import page", () => {
    expect(IMPORTS_HREF).toBe("/aktarim/akran");
  });

  it("leads back from the import pages to Sonuçlar", () => {
    const html = renderToStaticMarkup(<ResultsBackLink />);
    expect(html).toContain(`href="${RESULTS_HREF}"`);
    expect(html).toContain("Sonuçlara dön");
  });
});
