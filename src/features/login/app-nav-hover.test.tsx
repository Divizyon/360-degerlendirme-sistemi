import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// "Fareyle aç" (back since Efe, 23 Ara): the closed rail opens while the pointer or keyboard focus is on it.
vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/sidebar-preference", () => ({ useSidebarMode: () => "hover" }));

import {
  AppNav,
  DESKTOP_SIDEBAR_ID,
  INITIAL_SIDEBAR_PRESENCE,
  nextSidebarPresence,
  sidebarExpanded,
  type SidebarPresenceEvent,
} from "./app-nav";

/** Runs pointer/focus events through the menu state and says whether the menu is open. */
function openAfter(...events: SidebarPresenceEvent[]): boolean {
  return sidebarExpanded({ mode: "hover", buttonOpen: false, ...events.reduce(nextSidebarPresence, INITIAL_SIDEBAR_PRESENCE) });
}

const enter: SidebarPresenceEvent = { type: "pointerEnter" };
const leave: SidebarPresenceEvent = { type: "pointerLeave" };
const click: SidebarPresenceEvent = { type: "focusIn", keyboard: false };
const tab: SidebarPresenceEvent = { type: "focusIn", keyboard: true };
const dismiss: SidebarPresenceEvent = { type: "dismiss" };

describe("menu opened by the pointer (Efe, 23 Ara)", () => {
  it("opens on hover and closes on leave, also after a click inside", () => {
    expect(openAfter()).toBe(false);
    expect(openAfter(enter)).toBe(true);
    expect(openAfter(enter, leave)).toBe(false);
    expect(openAfter(enter, click, leave)).toBe(false);
  });

  it("closes with a link and stays closed until the pointer comes in again", () => {
    expect(openAfter(enter, click, dismiss)).toBe(false);
    expect(openAfter(enter, click, dismiss, leave)).toBe(false);
    expect(openAfter(enter, click, dismiss, leave, enter)).toBe(true);
  });

  it("opens on the next hover after the backdrop closed it from outside", () => {
    expect(openAfter(tab, { type: "focusOut" }, dismiss, enter)).toBe(true);
  });

  it("stays open for keyboard focus inside, and closes once focus leaves", () => {
    expect(openAfter(enter, tab, leave)).toBe(true);
    expect(openAfter(enter, tab, leave, { type: "focusOut" })).toBe(false);
  });

  it("renders closed, with the menu button hidden", () => {
    const html = renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
    const start = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const tag = html.slice(start, html.indexOf(">", start));
    expect(tag).toContain('data-expanded="false"');
    expect(tag).toContain('data-pinned="false"');
    expect(tag).toContain('data-auto-open="true"');
    expect(html.slice(start)).toContain("group-data-[auto-open=true]/side:hidden");
  });
});
