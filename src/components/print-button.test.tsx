import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PrintButton } from "./print-button";

describe("PrintButton", () => {
  it("renders an enabled PDF button that hides itself in print media", () => {
    const html = renderToStaticMarkup(<PrintButton />);

    expect(html).toContain("PDF");
    expect(html).toContain("data-print-hidden");
    expect(html).toContain("print:hidden");
    expect(html).not.toContain('disabled=""');
  });

  it("can be the page's primary (orange) action with its own label", () => {
    const html = renderToStaticMarkup(<PrintButton label="PDF olarak indir" variant="default" />);

    expect(html).toContain("PDF olarak indir");
    expect(html).toContain("data-print-hidden");
    expect(html).toContain("bg-[var(--accent-default)]");
    expect(renderToStaticMarkup(<PrintButton />)).not.toContain("bg-[var(--accent-default)]");
  });
});
