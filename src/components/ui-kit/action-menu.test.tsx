import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ActionMenu } from "./action-menu";

describe("ActionMenu", () => {
  it("is a menu button; the links are also listed without the script", () => {
    const html = renderToStaticMarkup(<ActionMenu items={[{ label: "Aktarım", href: "/aktarim/akran" }]} />);
    expect(html).toMatch(/<button[^>]*aria-haspopup="menu"[^>]*>İşlemler/);
    expect(html).toMatch(/<noscript>.*href="\/aktarim\/akran"[^>]*>Aktarım<.*<\/noscript>/);
  });

  it("draws nothing without items", () => {
    expect(renderToStaticMarkup(<ActionMenu items={[]} />)).toBe("");
  });
});
