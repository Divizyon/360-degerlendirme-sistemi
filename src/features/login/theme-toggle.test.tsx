import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { AppNav } from "./app-nav";
import {
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  applyTheme,
  nextTheme,
  resolveInitialTheme,
  themeToggleLabel,
} from "./theme";
import { ThemeToggle } from "./theme-toggle";

describe("theme helpers", () => {
  it("resolves stored theme over system preference and falls back on first visit", () => {
    expect(resolveInitialTheme("dark", false)).toBe("dark");
    expect(resolveInitialTheme("light", true)).toBe("light");
    expect(resolveInitialTheme(null, true)).toBe("dark");
    expect(resolveInitialTheme(null, false)).toBe("light");
    expect(resolveInitialTheme("invalid", true)).toBe("dark");
  });

  it("toggles between light and dark", () => {
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("light");
  });

  it("returns Turkish accessible labels describing the target theme", () => {
    expect(themeToggleLabel("light")).toBe("Koyu tema");
    expect(themeToggleLabel("dark")).toBe("Açık tema");
  });

  it("applies .dark class and persists choice in localStorage", () => {
    const toggle = vi.fn();
    const setItem = vi.fn();

    applyTheme("dark", { classList: { toggle } }, { setItem });
    expect(toggle).toHaveBeenCalledWith("dark", true);
    expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, "dark");

    applyTheme("light", { classList: { toggle } }, { setItem });
    expect(toggle).toHaveBeenCalledWith("dark", false);
    expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, "light");
  });

  it("does not throw if storage writes fail", () => {
    const toggle = vi.fn();
    const setItem = vi.fn(() => {
      throw new Error("QuotaExceededError");
    });

    expect(() => applyTheme("dark", { classList: { toggle } }, { setItem })).not.toThrow();
    expect(toggle).toHaveBeenCalledWith("dark", true);
  });

  it("provides a pre-paint init script reading storage and system preference", () => {
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_INIT_SCRIPT).toContain("classList.toggle('dark'");
  });
});

describe("ThemeToggle", () => {
  it("renders an accessible button with Turkish label and icon", () => {
    const html = renderToStaticMarkup(<ThemeToggle />);

    expect(html).toContain('type="button"');
    expect(html).toContain('data-slot="theme-toggle"');
    expect(html).toContain('aria-label="Koyu tema"');
    expect(html).toContain('title="Koyu tema"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("<svg");
  });

  it("is placed in the desktop top bar between search and notification bell", () => {
    const html = renderToStaticMarkup(
      <AppNav role="program_ekibi" pendingEvaluationCountPromise={null} />,
    );
    const topbarStart = html.indexOf("data-app-topbar");
    const topbarEnd = html.indexOf("</header>", topbarStart);
    const topbar = html.slice(topbarStart, topbarEnd);

    const searchIndex = topbar.indexOf("Kişi, ekip ya da soru ara");
    const toggleIndex = topbar.indexOf('data-slot="theme-toggle"');
    const bellIndex = topbar.indexOf("Bildirimler");

    expect(searchIndex).toBeGreaterThan(-1);
    expect(toggleIndex).toBeGreaterThan(searchIndex);
    expect(bellIndex).toBeGreaterThan(toggleIndex);
  });
});
