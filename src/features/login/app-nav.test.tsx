import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { AppNav } from "./app-nav";

function extractMobileBottomNav(html: string): string {
  const start = html.indexOf('aria-label="Alt menü"');
  if (start === -1) return "";
  const end = html.indexOf("</nav>", start);
  return html.slice(start, end === -1 ? undefined : end);
}

describe("AppNav mobile bottom bar", () => {
  it("uses short mobile labels with full aria-label/title and wrapping on 5-tab mentor bar", () => {
    const html = renderToStaticMarkup(
      <AppNav role="mentor" pendingEvaluationCountPromise={null} />,
    );
    const mobileNav = extractMobileBottomNav(html);

    expect(mobileNav).toContain("min-w-0");
    expect(mobileNav).toContain("min-h-14");
    expect(mobileNav).toContain("break-words");
    expect(mobileNav).not.toContain("truncate");
    expect(mobileNav).toContain(">Görevler</span>");
    expect(mobileNav).toContain(">Sonuçlar</span>");
    expect(mobileNav).toContain(">Ekip sonuçları</span>");
    expect(mobileNav).toContain(">Geri bildirim</span>");
    expect(mobileNav).toContain(">Diğer</span>");
    expect(mobileNav).toContain('aria-label="Değerlendirmelerim"');
    expect(mobileNav).toContain('title="Değerlendirmelerim"');
    expect(mobileNav).toContain('aria-label="Sonuçlarım"');
    expect(mobileNav).toContain('title="Sonuçlarım"');
    expect(mobileNav).toContain('aria-label="Geri bildirimlerim"');
    expect(mobileNav).toContain('title="Geri bildirimlerim"');
    // Desktop sidebar keeps full labels
    expect(html).toContain(">Değerlendirmelerim</span>");
    expect(html).toContain(">Geri bildirimlerim</span>");
  });

  it("allows 5-tab program_ekibi labels to shrink and wrap without truncate", () => {
    const html = renderToStaticMarkup(
      <AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />,
    );
    const mobileNav = extractMobileBottomNav(html);

    expect(mobileNav).toContain("min-w-0");
    expect(mobileNav).toContain("break-words");
    expect(mobileNav).not.toContain("truncate");
    expect(mobileNav).toContain(">Ekip sonuçları</span>");
    expect(mobileNav).toContain(">Diğer</span>");
  });

  it("omits mobile bottom bar for direktor", () => {
    const html = renderToStaticMarkup(
      <AppNav role="direktor" pendingEvaluationCountPromise={null} />,
    );

    expect(extractMobileBottomNav(html)).toBe("");
  });
});
