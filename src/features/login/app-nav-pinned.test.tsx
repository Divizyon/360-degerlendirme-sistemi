import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Efe rev48: "Her zaman açık" keeps the desktop menu open beside the content.
vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/sidebar-preference", () => ({ useSidebarMode: () => "pinned" }));

import { AppNav, DESKTOP_SIDEBAR_ID, sidebarExpanded } from "./app-nav";

function render() {
  return renderToStaticMarkup(<AppNav role="katilimci" pendingEvaluationCountPromise={null} />);
}

describe("AppNav with the menu always open (Efe rev48)", () => {
  it("renders the desktop menu open, without the menu button, backdrop or shadow", () => {
    const html = render();
    const start = html.indexOf(`<aside id="${DESKTOP_SIDEBAR_ID}"`);
    const aside = html.slice(start, html.indexOf("</aside>", start));

    expect(aside).toContain(`data-expanded="true"`);
    expect(aside).toContain(`data-pinned="true"`);
    expect(aside).toContain("lg:data-[pinned=true]:shadow-none");
    expect(aside).not.toContain("data-sidebar-toggle");
    // No blurred backdrop: nothing to cover and nothing to click away.
    expect(html).not.toContain("data-sidebar-backdrop");
  });

  it("moves the top bar beside the open menu on desktop only", () => {
    const html = render();
    const start = html.indexOf("data-app-topbar");
    const header = html.slice(start, html.indexOf(">", start));
    expect(header).toContain("sm:pl-[72px] lg:pl-[var(--sidebar-rail-width,72px)]");
  });

  it("keeps the narrow-screen rail as it was (button-free icon rail, lg:hidden)", () => {
    const html = render();
    expect(html).toContain("lg:hidden");
  });

  it("hides scrollbars on both sidebar menus and defines scrollbar-none in globals.css", () => {
    const html = render();
    const navMatches = Array.from(
      html.matchAll(/<nav[^>]*aria-label="Ana menü"[^>]*>/g),
      (match) => match[0],
    );
    expect(navMatches).toHaveLength(2);
    for (const navTag of navMatches) {
      expect(navTag).toContain("overflow-y-auto");
      expect(navTag).toContain("scrollbar-none");
    }

    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain("@utility scrollbar-none");
  });

  it("smoothly transitions padding-left on both the top bar and layout content wrapper", () => {
    const html = render();
    const start = html.indexOf("data-app-topbar");
    const header = html.slice(start, html.indexOf(">", start));
    const motionClasses = [
      "lg:transition-[padding-left]",
      "duration-[420ms]",
      "ease-[cubic-bezier(0.4,0,0.2,1)]",
      "motion-reduce:transition-none",
    ];
    for (const cls of motionClasses) {
      expect(header).toContain(cls);
    }

    const layout = readFileSync(resolve(process.cwd(), "src/app/layout.tsx"), "utf8");
    const wrapperLine = layout
      .split(/\r?\n/)
      .find((line) => line.includes("lg:pl-[var(--sidebar-rail-width,72px)]"));
    expect(wrapperLine).toBeDefined();
    for (const cls of motionClasses) {
      expect(wrapperLine).toContain(cls);
    }
  });
});

describe("sidebarExpanded pinned (Efe rev48)", () => {
  const base = { autoOpen: false, buttonOpen: false, hoverOpen: false, focusOpen: false, dismissed: false };

  it("stays open whatever happens: no hover, a link click (dismissed), the pointer leaving", () => {
    expect(sidebarExpanded({ ...base, pinned: true })).toBe(true);
    expect(sidebarExpanded({ ...base, pinned: true, dismissed: true })).toBe(true);
    expect(sidebarExpanded({ ...base, pinned: true, autoOpen: true })).toBe(true);
  });

  it("does not change the other modes", () => {
    expect(sidebarExpanded({ ...base, pinned: false, buttonOpen: true })).toBe(true);
    expect(sidebarExpanded({ ...base, pinned: false, buttonOpen: true, dismissed: true })).toBe(false);
    expect(sidebarExpanded({ ...base, pinned: false, autoOpen: true, hoverOpen: true })).toBe(true);
  });
});
