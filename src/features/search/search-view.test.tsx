import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SearchView } from "./search-view";

describe("SearchView", () => {
  it("shows the title, groups and links; unlinked results have no anchor", () => {
    const html = renderToStaticMarkup(
      <SearchView
        results={{
          check: { status: "ok", query: "de" },
          groups: [
            {
              kind: "user",
              label: "Kişiler",
              items: [{ kind: "user", id: "u1", title: "Deniz Ak", subtitle: "Demo Ekip", href: null }],
            },
            {
              kind: "period",
              label: "Dönemler",
              items: [{ kind: "period", id: "p1", title: "Sprint 1", subtitle: "Açık", href: "/sonuclarim/p1" }],
            },
          ],
        }}
      />,
    );
    expect(html).toContain("“de” için sonuçlar");
    expect(html).toContain("Kişiler");
    expect(html).toContain('href="/sonuclarim/p1"');
    expect(html).not.toContain('href="/envanter-gelisimi');
    expect(html).toContain('value="de"');
  });

  it("warns for a short query and shows the empty state", () => {
    expect(renderToStaticMarkup(<SearchView results={{ check: { status: "tooShort", query: "d" }, groups: [] }} />)).toContain(
      "en az 2 karakter",
    );
    expect(renderToStaticMarkup(<SearchView results={{ check: { status: "ok", query: "zz" }, groups: [] }} />)).toContain(
      "Sonuç bulunamadı",
    );
  });
});
