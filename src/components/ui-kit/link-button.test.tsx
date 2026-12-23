import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LinkButton } from "./link-button";

describe("LinkButton", () => {
  it("is a real link that looks like the small outline button, never underlined", () => {
    const html = renderToStaticMarkup(
      <LinkButton href="/bildirimler" arrow>
        Tüm bildirimler
      </LinkButton>,
    );
    expect(html).toMatch(/^<a [^>]*href="\/bildirimler"/);
    expect(html).toContain("border-[var(--border-card)]");
    expect(html).toContain("after:h-11");
    expect(html).toContain("lucide-arrow-right");
    expect(html).not.toContain("underline");
  });
});
