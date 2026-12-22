import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BackLink } from "./back-link";

describe("BackLink (Efe 23 Ara: geri tuşu buton olsun)", () => {
  it("is a real link styled as a small outline button, the arrow first", () => {
    const html = renderToStaticMarkup(<BackLink href="/donemler?donem=7">Değerlendirme dönemleri</BackLink>);
    expect(html).toMatch(/^<a [^>]*href="\/donemler\?donem=7"/);
    expect(html).toContain('data-slot="back-link"');
    // buttonVariants base class: the global button hover (lift + amber edge) keys on it.
    expect(html).toContain("bg-clip-padding");
    expect(html).toContain("border-[var(--border-card)]");
    expect(html).toContain("h-9");
    // The arrow slides only when motion is allowed.
    expect(html).toMatch(/<svg[^>]*lucide-arrow-left[^>]*motion-safe:group-hover\/back:-translate-x-0.5/);
    expect(html).toMatch(/<\/svg>Değerlendirme dönemleri<\/a>$/);
  });

  it("passes link props such as aria-label through", () => {
    const html = renderToStaticMarkup(
      <BackLink href="/sonuclar/ekipler" aria-label="Sonuçlara dön">
        Geri
      </BackLink>,
    );
    expect(html).toContain('aria-label="Sonuçlara dön"');
  });
});
