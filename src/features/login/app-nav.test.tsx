import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { prerender } from "react-dom/static";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ROLES } from "@/lib/auth/roles";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import {
  AppNav,
  DESKTOP_SIDEBAR_ID,
  INITIAL_SIDEBAR_PRESENCE,
  nextSidebarPresence,
  SidebarToggle,
  sidebarExpanded,
  type SidebarPresenceEvent,
  userInitials,
} from "./app-nav";

/** Runs pointer/focus events through the menu state and says whether the menu is open. */
function openAfter(events: SidebarPresenceEvent[], { autoOpen = true, buttonOpen = false } = {}): boolean {
  const presence = events.reduce(nextSidebarPresence, INITIAL_SIDEBAR_PRESENCE);
  return sidebarExpanded({ autoOpen, buttonOpen, ...presence });
}

describe("auto-open menu closes when the pointer leaves (Efe bug)", () => {
  it("opens on hover and closes on leave", () => {
    expect(openAfter([{ type: "pointerEnter" }])).toBe(true);
    expect(openAfter([{ type: "pointerEnter" }, { type: "pointerLeave" }])).toBe(false);
  });

  it("closes on leave after a link was clicked (mouse focus does not hold it open)", () => {
    const clickLink: SidebarPresenceEvent[] = [
      { type: "pointerEnter" },
      { type: "focusIn", keyboard: false },
      { type: "dismiss" },
    ];
    expect(openAfter(clickLink)).toBe(false);
    expect(openAfter([...clickLink, { type: "pointerLeave" }])).toBe(false);
  });

  it("closes on leave after clicking an item without navigating", () => {
    expect(openAfter([{ type: "pointerEnter" }, { type: "focusIn", keyboard: false }, { type: "pointerLeave" }])).toBe(
      false,
    );
  });

  it("stays open for keyboard focus inside the menu, and closes once focus leaves", () => {
    const keyboard: SidebarPresenceEvent[] = [{ type: "pointerEnter" }, { type: "focusIn", keyboard: true }, { type: "pointerLeave" }];
    expect(openAfter(keyboard)).toBe(true);
    expect(openAfter([...keyboard, { type: "focusOut" }])).toBe(false);
  });

  it("keeps button mode as it was: hover and focus do not open it", () => {
    expect(openAfter([{ type: "pointerEnter" }, { type: "focusIn", keyboard: true }], { autoOpen: false })).toBe(false);
    expect(openAfter([{ type: "pointerLeave" }], { autoOpen: false, buttonOpen: true })).toBe(true);
    expect(openAfter([{ type: "dismiss" }], { autoOpen: false, buttonOpen: true })).toBe(false);
    expect(openAfter([{ type: "dismiss" }, { type: "reopen" }], { autoOpen: false, buttonOpen: true })).toBe(true);
  });
});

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
    // Efe (23 Ara): /sonuclar/ekipler is "Sprint sonuçları" in both menus; no Envanter sonuçları item.
    expect(mobileNav).toContain(">Sprint sonuçları</span>");
    expect(html).not.toContain("Envanter sonuçları");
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
    // Efe (23 Ara): no menu on phones, so a compact "360°" sits in the home link beside the mark.
    const homeLink = mobileHeader.slice(0, mobileHeader.indexOf("</a>"));
    expect(homeLink).toContain('aria-label="360° Değerlendirme"');
    expect(homeLink).toContain('data-wordmark-variant="compact"');
    expect(homeLink).toContain("text-[17px]");
  });
});

describe("AppNav desktop shell", () => {
  it("keeps the breadcrumb in the top bar and only a compact 360° wordmark for the tablet rail (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(
      <AppNav role="katilimci" pendingEvaluationCountPromise={null} />,
    );
    const start = html.indexOf("data-app-topbar");
    const topBar = html.slice(start, html.indexOf("</header>", start));

    expect(topBar).toContain('aria-label="Konum"');
    expect(topBar).toContain(">Benim</li>");
    expect(topBar).toContain('aria-current="page"');
    expect(topBar).toContain(">Değerlendirmelerim</li>");
    // The big wordmark moved into the desktop menu; the top bar keeps only "360°" below lg.
    expect(topBar).not.toContain('data-wordmark-variant="topbar"');
    expect(topBar).not.toContain("data-wordmark-subtitle");
    const linkStart = topBar.indexOf("data-topbar-wordmark");
    const link = topBar.slice(topBar.lastIndexOf("<a", linkStart), topBar.indexOf("</a>", linkStart));
    expect(link).toContain("lg:hidden");
    expect(link).toContain('data-wordmark-variant="compact"');
    expect(link).toContain('aria-label="360° Değerlendirme"');
    // Tighter row: no empty band above the page content.
    const rowStart = topBar.indexOf("data-app-topbar-row");
    const row = topBar.slice(rowStart, topBar.indexOf(">", rowStart));
    expect(row).toContain("pt-3");
    expect(row).not.toContain("pt-[18px]");
  });

  it("starts the page content higher under the top bar (Efe, 23 Ara)", () => {
    const layout = readFileSync(resolve(process.cwd(), "src/app/layout.tsx"), "utf8");
    expect(layout).toContain("group-has-[[data-app-topbar]]/shell:sm:pt-6");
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

  it("shows the Divizyon logo with the 360° wordmark under it in the menu head, one name for screen readers (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(<AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />);
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const head = html.slice(asideStart, html.indexOf("</a>", asideStart));
    expect(head).toContain('aria-label="Divizyon 360° Değerlendirme"');
    expect(head).toContain("h-[84px]");
    // The wordmark sits after the logo, both words on one line, light fill for the dark menu.
    const logoIndex = head.indexOf("data-sidebar-logo");
    const wordmarkIndex = head.indexOf('data-wordmark-variant="sidebar"');
    expect(wordmarkIndex).toBeGreaterThan(logoIndex);
    expect(head).toContain("whitespace-nowrap");
    expect(head).toContain("[--wordmark-fill:var(--sidebar-foreground)]");
    // Efe (21 Ara): the larger logo with the lava layer (SidebarLogo).
    expect(head).toContain("data-sidebar-logo");
    expect(head).toContain("sidebar-logo-lava");
    expect(head).toContain('alt="Divizyon"');
    expect(head).toContain("h-[26px]");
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

describe("sidebarExpanded (Efe rev22)", () => {
  const base = { autoOpen: false, buttonOpen: false, hoverOpen: false, focusOpen: false, dismissed: false };

  it("does not open on hover or focus when the preference is off (default)", () => {
    expect(sidebarExpanded({ ...base, hoverOpen: true })).toBe(false);
    expect(sidebarExpanded({ ...base, focusOpen: true })).toBe(false);
  });

  it("opens on hover or focus when the preference is on", () => {
    expect(sidebarExpanded({ ...base, autoOpen: true, hoverOpen: true })).toBe(true);
    expect(sidebarExpanded({ ...base, autoOpen: true, focusOpen: true })).toBe(true);
    expect(sidebarExpanded({ ...base, autoOpen: true })).toBe(false);
  });

  it("opens with the button when the preference is off and stays closed after Esc/backdrop/link until left", () => {
    expect(sidebarExpanded({ ...base, buttonOpen: true })).toBe(true);
    expect(sidebarExpanded({ ...base, buttonOpen: true, dismissed: true })).toBe(false);
    expect(sidebarExpanded({ ...base, autoOpen: true, hoverOpen: true, dismissed: true })).toBe(false);
    expect(sidebarExpanded({ ...base, autoOpen: true, focusOpen: true, dismissed: true })).toBe(false);
  });

  it("ignores a leftover button state while auto open is on (the button is hidden then)", () => {
    expect(sidebarExpanded({ ...base, autoOpen: true, buttonOpen: true })).toBe(false);
  });

  it("renders closed on the server whatever the preference", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    const asideStart = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const aside = html.slice(asideStart, html.indexOf(">", asideStart));
    expect(aside).toContain(`data-expanded="false"`);
    expect(aside).toContain(`data-auto-open="false"`);
  });
});
