import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LoginBackdrop } from "./login-backdrop";

describe("LoginBackdrop", () => {
  const html = renderToStaticMarkup(<LoginBackdrop />);

  it("draws the rings behind the card, hidden from screen readers and without raw colours", () => {
    expect(html).toMatch(/<div aria-hidden="true" data-login-backdrop=""/);
    expect(html).toContain("-z-10");
    expect(html.match(/data-login-orbit=""/g)).toHaveLength(4);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?!\))/);
  });

  it("no longer draws the big blurred logo", () => {
    expect(html).not.toContain("/brand/divizyon-logo");
    expect(html).not.toContain("blur-");
  });

  it("turns every ring and keeps them still for reduced motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    for (const orbit of [1, 2, 3, 4]) expect(html).toContain(`login-orbit login-orbit-${orbit}`);
    expect(css).toMatch(/\.login-orbit\s*\{[^}]*animation:\s*login-orbit-spin/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.login-orbit,/);
  });

  it("pins the theme toggle to the bottom-right corner", () => {
    expect(html).toContain("fixed right-6 bottom-6");
    expect(html).toContain('data-slot="theme-toggle"');
  });
});
