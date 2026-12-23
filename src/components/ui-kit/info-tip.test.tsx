import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { InfoTip } from "./info-tip";

describe("InfoTip", () => {
  it("is a real button whose label is the text, so touch, keyboard and screen readers reach it", () => {
    const html = renderToStaticMarkup(<InfoTip text="Yalnızca ortalamalar gösterilir." />);
    expect(html).toMatch(/^<button[^>]*type="button"/);
    expect(html).toContain('aria-label="Yalnızca ortalamalar gösterilir."');
    expect(html).not.toContain("title=");
  });
});
