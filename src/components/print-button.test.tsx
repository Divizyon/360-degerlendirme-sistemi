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
});
