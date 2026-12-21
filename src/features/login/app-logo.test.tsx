import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AppLogo, SIDEBAR_LOGO_HEIGHT_PX, SidebarLogo } from "./app-logo";

describe("AppLogo", () => {
  it("renders square dark SVG mark without D box in compact light mode", () => {
    const defaultHtml = renderToStaticMarkup(<AppLogo variant="light" compact />);

    expect(defaultHtml).not.toContain(">D<");
    expect(defaultHtml).not.toContain("bg-[var(--accent-default)]");
    expect(defaultHtml).toContain('src="/brand/divizyon-mark-dark.svg"');
    expect(defaultHtml).toContain('alt=""');
    expect(defaultHtml).toContain('aria-hidden="true"');
    expect(defaultHtml).toContain("size-8");

    const mobileHtml = renderToStaticMarkup(
      <AppLogo variant="light" compact compactSize="md" />,
    );

    expect(mobileHtml).toContain('src="/brand/divizyon-mark-dark.svg"');
    expect(mobileHtml).toContain("size-10");
  });

  it("renders square light SVG mark without D box in compact dark mode", () => {
    const html = renderToStaticMarkup(<AppLogo variant="dark" compact />);

    expect(html).not.toContain(">D<");
    expect(html).not.toContain("bg-[var(--accent-default)]");
    expect(html).toContain('src="/brand/divizyon-mark-light.svg"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("size-8");
  });

  it("keeps full wordmark logos unchanged when compact is false", () => {
    const lightHtml = renderToStaticMarkup(<AppLogo variant="light" />);
    const darkHtml = renderToStaticMarkup(<AppLogo variant="dark" />);

    expect(lightHtml).toContain('src="/brand/divizyon-logo-dark.svg"');
    expect(lightHtml).toContain('alt="Divizyon"');
    expect(lightHtml).toContain("360° Değerlendirme");

    expect(darkHtml).toContain('src="/brand/divizyon-logo-light.svg"');
    expect(darkHtml).toContain('alt="Divizyon"');
    expect(darkHtml).toContain("360° Değerlendirme");
  });
});

describe("SidebarLogo (Efe, 21 Ara)", () => {
  it("is ~15-25% larger than the old 22px and keeps the logo file and name", () => {
    const html = renderToStaticMarkup(<SidebarLogo />);
    expect(SIDEBAR_LOGO_HEIGHT_PX / 22).toBeGreaterThanOrEqual(1.15);
    expect(SIDEBAR_LOGO_HEIGHT_PX / 22).toBeLessThanOrEqual(1.25);
    expect(html).toContain(`h-[${SIDEBAR_LOGO_HEIGHT_PX}px]`);
    expect(html).toContain('src="/brand/divizyon-logo-light.svg"');
    expect(html).toContain('alt="Divizyon"');
    // Width from the file's ratio stays well inside the 272px menu (26px left padding).
    expect(Math.round((SIDEBAR_LOGO_HEIGHT_PX * 1000) / 249)).toBeLessThan(272 - 26);
  });

  it("puts the lava layer over the logo, hidden from screen readers", () => {
    const html = renderToStaticMarkup(<SidebarLogo />);
    expect(html).toMatch(/<span aria-hidden="true" data-sidebar-logo-lava="" class="sidebar-logo-lava [^"]*absolute inset-0/);
  });

  it("reuses the wordmark lava (same blobs and timings), masked by the logo, still for reduced motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toMatch(/\.wordmark-lava,\s*\.sidebar-logo-lava\s*\{[\s\S]*?wordmark-lava-1 7s[\s\S]*?wordmark-lava-4 17s/);
    expect(css).toMatch(/\.sidebar-logo-lava\s*\{[^}]*mask:\s*url\("\/brand\/divizyon-logo-light\.svg"\)/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.sidebar-logo-lava,/);
  });
});
