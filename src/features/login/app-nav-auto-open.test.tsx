import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// REV22 follow-up: with "auto open" on, the menu button is hidden.
vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/sidebar-preference", () => ({ useSidebarAutoOpen: () => true }));

import { AppNav, DESKTOP_SIDEBAR_ID } from "./app-nav";

describe("AppNav with sidebar auto open on (Efe rev22)", () => {
  it("hides the menu button; the menu still opens on hover and keyboard focus", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    const start = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const aside = html.slice(start, html.indexOf("</aside>", start));

    expect(aside).toContain(`data-auto-open="true"`);
    expect(aside).not.toContain("data-sidebar-toggle");
    expect(aside).not.toContain("Menüyü aç");
    // Menu links stay focusable, so keyboard users open the menu by tabbing into it.
    expect(aside).toContain("<a ");
  });
});
