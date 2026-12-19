import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LoginBackdrop } from "./login-backdrop";

describe("LoginBackdrop (Efe rev17)", () => {
  const html = renderToStaticMarkup(<LoginBackdrop />);

  it("draws a large blurred logo behind the cards, hidden from screen readers", () => {
    expect(html).toContain('data-login-backdrop=""');
    expect(html).toMatch(/data-login-backdrop=""[^>]*aria-hidden="true"|aria-hidden="true"[^>]*data-login-backdrop=""/);
    expect(html).toContain("-z-10");
    expect(html).toContain("blur-[10px]");
    expect(html).toContain("/brand/divizyon-logo-dark.svg");
    expect(html).toContain("/brand/divizyon-logo-light.svg");
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("runs the lava blobs inside the logo and keeps them still for reduced motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    expect(html).toContain("login-lava");
    expect(css).toMatch(/\.login-lava\s*\{[\s\S]*?mask:\s*url\("\/brand\/divizyon-logo-light\.svg"\)/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.login-lava,/);
  });

  it("pins the theme toggle to the bottom-right corner", () => {
    expect(html).toContain("fixed right-6 bottom-6");
    expect(html).toContain('data-slot="theme-toggle"');
  });
});
