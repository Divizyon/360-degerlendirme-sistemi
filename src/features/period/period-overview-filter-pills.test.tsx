import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  filterPillValueText,
  type OverviewFilterPill,
  PeriodOverviewFilterPills,
} from "./period-overview-filter-pills";

const pills: OverviewFilterPill[] = [
  {
    id: "overview-iteration",
    name: "donem",
    label: "Program dönemi",
    value: "7",
    options: [
      { id: 7, name: "Güz 2026" },
      { id: 6, name: "Bahar 2026" },
    ],
    withCalendarIcon: true,
  },
  {
    id: "overview-sprint",
    name: "sprint",
    label: "Sprint",
    value: "",
    allLabel: "Tümü",
    options: [{ id: 11, name: "Sprint 1" }],
  },
  {
    id: "overview-status",
    name: "status",
    label: "Durum",
    value: "active",
    allLabel: "Tümü",
    options: [
      { id: "draft", name: "Taslak" },
      { id: "active", name: "Açık" },
    ],
  },
];

describe("filterPillValueText", () => {
  it("shows the chosen option, the all text, or the first option", () => {
    expect(filterPillValueText(pills[0]!)).toBe("Güz 2026");
    expect(filterPillValueText(pills[1]!)).toBe("Tümü");
    expect(filterPillValueText({ ...pills[2]!, value: "missing" })).toBe("Tümü");
    expect(filterPillValueText({ value: "", options: [{ id: 1, name: "İlk" }] })).toBe("İlk");
    expect(filterPillValueText({ value: "", options: [] })).toBe("—");
  });
});

describe("PeriodOverviewFilterPills", () => {
  const html = renderToStaticMarkup(
    <PeriodOverviewFilterPills pills={pills} hidden={{ q: "mobil", gorunum: "liste" }} />,
  );

  it("sends a GET form to /donemler with the same parameter names", () => {
    expect(html).toMatch(/<form[^>]*action="\/donemler"/);
    expect(html).toContain('name="donem"');
    expect(html).toContain('name="sprint"');
    expect(html).toContain('name="status"');
  });

  it("makes each pill a real select with its label, laid over the pill", () => {
    expect(html.match(/data-slot="filter-pill"/g)).toHaveLength(3);
    for (const pill of pills) {
      expect(html).toContain(`<label for="${pill.id}"`);
      expect(html).toContain(`<select id="${pill.id}"`);
    }
    expect(html).toContain("absolute inset-0");
    expect(html).toContain("opacity-0");
    expect(html).toContain("rounded-full");
  });

  it("shows the label and the chosen value, with the calendar icon on the first pill only", () => {
    expect(html).toContain(">Program dönemi</label>");
    expect(html).toContain(">Güz 2026</span>");
    expect(html).toContain(">Açık</span>");
    expect(html.match(/lucide-calendar-days/g)).toHaveLength(1);
    expect(html.match(/lucide-chevron-down/g)).toHaveLength(3);
  });

  it("offers Tümü only where there is an all option and keeps the selection", () => {
    expect(html.match(/<option value=""( selected="")?>Tümü<\/option>/g)).toHaveLength(2);
    expect(html).toContain('<option value="" selected="">Tümü</option>');
    expect(html).toMatch(/<option value="7" selected="">Güz 2026<\/option>/);
    expect(html).toMatch(/<option value="active" selected="">Açık<\/option>/);
  });

  it("keeps the other parameters and has a no-script submit button", () => {
    expect(html).toContain('<input type="hidden" name="q" value="mobil"/>');
    expect(html).toContain('<input type="hidden" name="gorunum" value="liste"/>');
    expect(html).toContain("<noscript>");
    expect(html).toContain("Uygula");
  });
});
