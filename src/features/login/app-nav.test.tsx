import { prerender } from "react-dom/static";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ROLES } from "@/lib/auth/roles";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
// These tests cover the button mode; the default ("Her zaman açık") is in app-nav-pinned.test.tsx.
vi.mock("@/lib/sidebar-preference", () => ({ useSidebarMode: () => "button" }));

import {
  AppNav,
  DESKTOP_SIDEBAR_ID,
  HEAD_BAND_HEIGHT,
  SidebarToggle,
  sidebarExpanded,
  userInitials,
} from "./app-nav";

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
    expect(mobileNav).toContain('aria-label="Geri bildirimler"');
    expect(mobileNav).toContain('title="Geri bildirimler"');
    // Desktop sidebar keeps full labels
    expect(html).toContain(">Değerlendirmelerim</span>");
    expect(html).toContain(">Geri bildirimler</span>");
  });

  it("allows 5-tab program_ekibi labels to shrink and wrap without truncate", () => {
    const html = renderToStaticMarkup(
      <AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />,
    );
    const mobileNav = extractMobileBottomNav(html);

    expect(mobileNav).toContain("min-w-0");
    expect(mobileNav).toContain("break-words");
    expect(mobileNav).not.toContain("truncate");
    // Efe (22 Ara, revize): /sonuclar/ekipler is "Sonuçlar" in both menus; no short name needed.
    expect(mobileNav).toContain(">Sonuçlar</span>");
    expect(mobileNav).not.toContain("Ekip sonuçları");
    expect(mobileNav).toContain(">Diğer</span>");
    expect(html).not.toContain("Program ve ekip sonuçları");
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
  it("keeps the breadcrumb for screen readers and no 360° wordmark in the top bar (Efe 22 Ara)", () => {
    const html = renderToStaticMarkup(
      <AppNav role="katilimci" pendingEvaluationCountPromise={null} />,
    );
    const start = html.indexOf("data-app-topbar");
    const topBar = html.slice(start, html.indexOf("</header>", start));

    expect(topBar).toContain('aria-label="Konum"');
    expect(topBar).toContain(">Benim</li>");
    expect(topBar).toContain('aria-current="page"');
    expect(topBar).toContain(">Değerlendirmelerim</li>");
    expect(topBar).not.toContain('data-wordmark="360"');
    expect(topBar).not.toContain("360° Değerlendirme</");
  });

  it("shows the user button with name, initials and role in the top bar", () => {
    const html = renderToStaticMarkup(
      <AppNav role="program_ekibi" userName="Ada Yılmaz" pendingEvaluationCountPromise={null} />,
    );
    const start = html.indexOf('aria-label="Kullanıcı menüsü"');
    expect(start).toBeGreaterThan(-1);
    const button = html.slice(start, html.indexOf("</button>", start));
    expect(button).toContain(">AY</span>");
    expect(button).toContain("Ada Yılmaz</b>");
    expect(button).toContain("Program ekibi</span>");
  });

  it("falls back to the role when the name is unknown", () => {
    expect(userInitials(null, "mentor")).toBe("M");
    expect(userInitials("elif kaya", "mentor")).toBe("EK");
  });

  it("animates desktop sidebar smoothly without layout snaps, fits all labels without truncation, and renders synced backdrop blur", () => {
    const html = renderToStaticMarkup(
      <AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />,
    );
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const asideEnd = html.indexOf("</aside>", asideStart);
    const desktopAside = html.slice(asideStart, asideEnd);

    expect(desktopAside).toContain("duration-[420ms]");
    expect(desktopAside).toContain("ease-[cubic-bezier(0.4,0,0.2,1)]");
    expect(desktopAside).toContain("motion-reduce:transition-none");
    expect(desktopAside).toContain('data-expanded="false"');
    // Efe rev50: narrower (was 312px); a long label wraps inside its fixed-width row instead of being cut.
    expect(desktopAside).toContain("lg:data-[expanded=true]:w-[272px]");
    expect(desktopAside).not.toContain("w-[312px]");
    expect(desktopAside).toContain("min-h-10 w-full shrink-0 py-1.5");
    expect(desktopAside).toContain("[overflow-wrap:anywhere]");
    expect(desktopAside).toContain("whitespace-nowrap");
    // No ellipsis truncation on sidebar menu labels
    expect(desktopAside).not.toContain("truncate");
    // No instant margin-auto teleport or display:none logo snap
    expect(desktopAside).not.toContain("my-auto");
    expect(desktopAside).not.toContain("group-hover/side:hidden");
    expect(desktopAside).not.toContain("group-hover/side:h-[42px]");
    expect(desktopAside).not.toContain("group-hover/side:size-[18px]");

    // Backdrop overlay uses theme token, backdrop blur, same motion curve, and is inactive when collapsed
    expect(html).toContain("data-sidebar-backdrop");
    expect(html).toContain('data-visible="false"');
    expect(html).toContain("bg-[var(--sidebar-backdrop)]");
    expect(html).toContain("backdrop-blur-[4px]");
    expect(html).toContain("pointer-events-none opacity-0");
  });

  it("shows the 360° wordmark in the menu head in place of the Divizyon logo (Efe 22 Ara)", () => {
    const html = renderToStaticMarkup(<AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />);
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const head = html.slice(asideStart, html.indexOf("</a>", asideStart));
    expect(head).toContain('aria-label="360° Değerlendirme"');
    expect(head).toContain("data-sidebar-wordmark");
    expect(head).toContain('data-wordmark="360"');
    // Closed rail: "Değerlendirme" faded out; it fades in when the menu opens. White base on the dark menu.
    expect(head).toContain("[&amp;_[data-wordmark-subtitle]]:opacity-0");
    expect(head).toContain("[&amp;_[data-wordmark-subtitle]]:invisible");
    expect(head).toContain("group-data-[expanded=true]/side:[&amp;_[data-wordmark-subtitle]]:visible");
    expect(head).toContain("group-data-[expanded=true]/side:[&amp;_[data-wordmark-subtitle]]:opacity-100");
    expect(head).toContain("[--text-primary:var(--sidebar-active-text)]");
    expect(head).not.toContain('alt="Divizyon"');
    expect(head).not.toContain("divizyon-stack-light");
  });

  it("opens only with the menu button, not on hover or focus (REV18)", () => {
    const html = renderToStaticMarkup(<AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />);
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    expect(asideStart).toBeGreaterThan(-1);
    const desktopAside = html.slice(asideStart, html.indexOf("</aside>", asideStart));

    // Collapsed by default, with a button that controls the sidebar.
    expect(desktopAside).toContain(`data-expanded="false"`);
    expect(desktopAside).toContain("data-sidebar-toggle");
    expect(desktopAside).toContain(`aria-expanded="false"`);
    expect(desktopAside).toContain(`aria-controls="${DESKTOP_SIDEBAR_ID}"`);
    expect(desktopAside).toContain(`aria-label="Menüyü aç"`);
    // No hover/focus driven opening left in the class list.
    expect(desktopAside).not.toContain("group-hover/side");
  });

  it("centres the top bar like the main content, right of the 72px rail (rev19)", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    const start = html.indexOf("data-app-topbar");
    const header = html.slice(start, html.indexOf(">", start));
    expect(header).toContain("sm:pl-[72px]");
    expect(header).not.toContain("max-w-[1440px]");
    const rowStart = html.indexOf("data-app-topbar-row");
    const row = html.slice(rowStart, html.indexOf(">", rowStart));
    expect(row).toContain("mx-auto");
    expect(row).toContain("max-w-[1440px]");
    expect(row).toContain("lg:px-10");
  });

  it("gives the menu head and the top bar one height, with their bottom lines on one line (Efe 23 Ara)", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    expect(HEAD_BAND_HEIGHT).toBe("h-16");
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const desktopHead = html.slice(html.indexOf("<div", asideStart), html.indexOf(">", html.indexOf("<div", asideStart)));
    expect(desktopHead).toContain(HEAD_BAND_HEIGHT);
    expect(desktopHead).toContain("border-b");
    const tabletStart = html.indexOf("<aside", asideStart + 10);
    const tabletHead = html.slice(html.indexOf("<div", tabletStart), html.indexOf(">", html.indexOf("<div", tabletStart)));
    expect(tabletHead).toContain(HEAD_BAND_HEIGHT);
    expect(tabletHead).toContain("border-b");
    const top = html.slice(html.indexOf("data-app-topbar"), html.indexOf(">", html.indexOf("data-app-topbar")));
    expect(top).toContain("border-b border-[var(--border-default)]");
    expect(top).toContain(HEAD_BAND_HEIGHT);
    const row = html.slice(html.indexOf("data-app-topbar-row"), html.indexOf(">", html.indexOf("data-app-topbar-row")));
    expect(row).toContain("h-full");
    expect(row).not.toContain("pt-[18px]");
  });

  it("turns the menu button into a close button when open", () => {
    const open = renderToStaticMarkup(<SidebarToggle expanded onToggle={() => {}} />);
    expect(open).toContain(`aria-expanded="true"`);
    expect(open).toContain(`aria-label="Menüyü kapat"`);
    expect(open).toContain("lucide-panel-left-close");

    const closed = renderToStaticMarkup(<SidebarToggle expanded={false} onToggle={() => {}} />);
    expect(closed).toContain(`aria-label="Menüyü aç"`);
    expect(closed).toContain("lucide-panel-left-open");
    expect(closed).toContain(`type="button"`);
  });

  it("renders Bildirimler in the desktop sidebar with unread count badge for all 4 roles while keeping top-bar bell", async () => {
    for (const role of ROLES) {
      const { prelude } = await prerender(
        <AppNav
          role={role}
          pendingEvaluationCountPromise={null}
          unreadNotificationCountPromise={Promise.resolve(4)}
          notificationBell={<button type="button" data-testid="top-bell">Zil</button>}
        />,
      );
      const html = await new Response(prelude).text();
      const asideStart = html.indexOf('<aside aria-label="Yan menü"');
      const asideEnd = html.indexOf("</aside>", asideStart);
      const desktopAside = html.slice(asideStart, asideEnd);

      expect(desktopAside).toContain('href="/bildirimler"');
      expect(desktopAside).toContain(">Bildirimler</span>");
      expect(desktopAside).toContain("lucide-bell");
      expect(html).toContain('data-unread-badge="sidebar"');
      expect(html).toContain(">4<span");
      expect(html).toContain('data-testid="top-bell"');
    }
  });

});

describe("AppNav notification bell", () => {
  it("renders the bell from the layout instead of the disabled one", () => {
    const html = renderToStaticMarkup(
      <AppNav
        role="katilimci"
        pendingEvaluationCountPromise={null}
        notificationBell={<button type="button" data-testid="bell">Zil</button>}
      />,
    );
    expect(html).toContain('data-testid="bell"');
    expect(html).not.toContain("Bildirimler (yakında)");
  });

  it("keeps the disabled bell when no bell is passed", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    expect(html).toContain("Bildirimler (yakında)");
  });
});

describe("AppNav top bar without search (Efe, 21 Ara)", () => {
  it("has no search box and no Ctrl K hint", () => {
    const html = renderToStaticMarkup(<AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />);
    expect(html).not.toContain('type="search"');
    expect(html).not.toContain("Kişi, ekip ya da soru ara");
    expect(html).not.toContain("Ctrl K");
    expect(html).not.toContain('href="/arama');
  });
});

describe("sidebarExpanded in the button mode (Efe 22 Ara: no hover mode)", () => {
  it("opens only with the button", () => {
    expect(sidebarExpanded({ pinned: false, buttonOpen: false })).toBe(false);
    expect(sidebarExpanded({ pinned: false, buttonOpen: true })).toBe(true);
  });

  it("renders closed in the button mode, with the menu button and no hover mode", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const aside = html.slice(asideStart, html.indexOf(">", asideStart));
    expect(aside).toContain(`data-expanded="false"`);
    expect(aside).toContain(`data-pinned="false"`);
    expect(aside).not.toContain("data-auto-open");
  });
});
