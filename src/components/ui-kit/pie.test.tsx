import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Pie } from "./pie";

describe("Pie", () => {
  it("names every segment, draws one slice each and writes the percentages", () => {
    const html = renderToStaticMarkup(
      <Pie
        label="Yetkinlik dağılımı"
        unit="soru"
        segments={[
          { label: "İletişim", value: 3, color: "var(--accent-default)" },
          { label: "Teknik", value: 1, color: "var(--status-info-fg)" },
          { label: "Boş", value: 0, color: "var(--status-error-fg)" },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Yetkinlik dağılımı: İletişim 3, Teknik 1, Boş 0"');
    expect(html.match(/data-pie-slice/g)).toHaveLength(2);
    expect(html).toContain(">%75<");
    expect(html).toContain(">%25<");
    expect(html).not.toContain("data-pie-tooltip");
  });
});
