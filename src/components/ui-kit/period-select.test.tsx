import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PeriodSelect } from "./period-select";

const options = [
  { id: "p3", label: "Sprint 3", description: "Yayımlandı", href: "/sonuclarim" },
  { id: "p2", label: "Sprint 2", description: "Yayımlandı", href: "/sonuclarim?donem=p2" },
  { id: "p1", label: "Sprint 1", href: "/sonuclarim?donem=p1", disabled: true },
];

describe("PeriodSelect", () => {
  it("is one dropdown showing the selected period name and its sub line", () => {
    const html = renderToStaticMarkup(<PeriodSelect label="Dönem" options={options} selectedId="p2" />);
    expect(html).toContain('aria-haspopup="listbox"');
    const trigger = html.slice(html.indexOf("<button"), html.indexOf("</button>"));
    expect(trigger).toContain("Sprint 2");
    expect(trigger).toContain("Yayımlandı");
    expect(trigger).not.toContain("Sprint 3");
    expect(html).toContain(">Dönem<");
  });

  it("keeps the choices as links without JS, the selected one marked, a disabled one not linked", () => {
    const html = renderToStaticMarkup(<PeriodSelect label="Dönem" options={options} selectedId="p2" />);
    const fallback = html.slice(html.indexOf("<noscript>"));
    expect(fallback).toContain('<a href="/sonuclarim" class="underline">Sprint 3');
    expect(fallback).toContain('<a href="/sonuclarim?donem=p2" aria-current="page"');
    expect(fallback).not.toContain("donem=p1");
    expect(fallback).toContain('aria-disabled="true"');
  });

  it("can hide the label for screen readers only, and says so when nothing is selected", () => {
    const html = renderToStaticMarkup(<PeriodSelect label="Dönem" hideLabel options={options} selectedId={null} />);
    expect(html).toContain('class="sr-only"');
    expect(html).toContain("Dönem seç");
  });
});
