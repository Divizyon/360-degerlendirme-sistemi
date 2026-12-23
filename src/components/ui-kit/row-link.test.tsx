import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ROW_ACTION, ROW_LINK_ROW, ROW_STRETCH, RowLink } from "./row-link";

describe("RowLink (Efe 23 Ara: satırın tamamı link, ok yok)", () => {
  it("is one real link whose ::after covers the row", () => {
    const html = renderToStaticMarkup(
      <RowLink href="/donemler/p1" aria-label="Sprint 1">
        Sprint 1
      </RowLink>,
    );
    expect(html).toMatch(/^<a [^>]*data-slot="row-link"/);
    expect(html).toContain("after:absolute after:inset-0");
    expect(html).toContain('href="/donemler/p1"');
    expect(html).toContain('aria-label="Sprint 1"');
    expect(html).not.toContain("<svg");
  });

  it("names the row and action classes", () => {
    expect(ROW_LINK_ROW).toBe("relative cursor-pointer");
    expect(ROW_ACTION).toBe("relative z-10");
    expect(ROW_STRETCH).toContain("after:inset-0");
  });
});
