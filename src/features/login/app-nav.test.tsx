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

  it("renders square SVG marks in collapsed rail and mobile top bar without D box", () => {
    const html = renderToStaticMarkup(
      <AppNav role="katilimci" pendingEvaluationCountPromise={null} />,
    );
    const headerStart = html.indexOf("<header");
    const headerEnd = html.indexOf("</header>", headerStart);
    const mobileHeader = html.slice(headerStart, headerEnd);

    expect(html).not.toContain(">D</span>");
    expect(html).toContain('src="/brand/divizyon-mark-light.svg"');
    expect(mobileHeader).toContain('src="/brand/divizyon-mark-dark.svg"');
    expect(mobileHeader).toContain("size-10");
    expect(mobileHeader).toContain("min-h-11");
    expect(mobileHeader).toContain("truncate");
  });
});

describe("AppNav desktop shell", () => {
  it("shows the menu group and page as a breadcrumb in the top bar", () => {
    const html = renderToStaticMarkup(
      <AppNav role="katilimci" pendingEvaluationCountPromise={null} />,
    );
    const start = html.indexOf("data-app-topbar");
    const topBar = html.slice(start, html.indexOf("</header>", start));

    expect(topBar).toContain('aria-label="Konum"');
    expect(topBar).toContain(">Benim</li>");
    expect(topBar).toContain('aria-current="page"');
    expect(topBar).toContain(">Değerlendirmelerim</li>");
  });

  it("shows the role in the sidebar user card and marks the active item", () => {
    const html = renderToStaticMarkup(
      <AppNav role="katilimci" pendingEvaluationCountPromise={null} />,
    );
    const start = html.indexOf('data-slot="user-card"');
    expect(start).toBeGreaterThan(-1);
    expect(html.slice(start, start + 1500)).toContain("Katılımcı");
    expect(html).toContain("before:bg-[var(--accent-on-inverse)]");
  });
});
