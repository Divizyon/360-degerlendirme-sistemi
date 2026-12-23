import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const address = { query: "" };
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(address.query),
  usePathname: () => "/donemler/p1/sonuclar",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { matchesFilters, ResultsPeopleList, type ResultsPerson } from "./results-people-list";
import { ResultsStatusStepper } from "./results-status-stepper";
import { resultSteps } from "./results-view";

const person = (id: string, name: string, scored: boolean, types: [string, string | null][]): ResultsPerson => ({
  id,
  name,
  scored,
  overallText: scored ? "3,5" : null,
  types: types.map(([typeId, text]) => ({ typeId, short: typeId === "self" ? "Öz" : typeId === "teammate" ? "Akran" : "Mentor", text })),
  content: <p>Detay {name}</p>,
});
const PEOPLE = [
  person("1", "Ayşe Kaya", true, [["self", "4,0"], ["teammate", "3,2"], ["mentor", "3,5"]]),
  person("2", "Burak Ateş", false, [["self", null], ["teammate", "2,8"], ["mentor", null]]),
  person("3", "Cem Işık", true, [["self", "3,0"], ["teammate", "3,9"], ["mentor", "4,1"]]),
];
const TYPES = [
  { value: "self", label: "Öz" },
  { value: "teammate", label: "Akran" },
  { value: "mentor", label: "Mentor" },
];
const render = (query = "") => {
  address.query = query;
  const html = renderToStaticMarkup(<ResultsPeopleList people={PEOPLE} typeOptions={TYPES} />);
  address.query = "";
  return html;
};
const text = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("ResultsPeopleList (Efe 23 Ara: filters and folding rows)", () => {
  it("shows every person as a closed row: name, short type scores, overall or Hesaplanamadı", () => {
    const html = render();
    expect(html.match(/data-person-row=""/g)).toHaveLength(3);
    expect(html.match(/<button type="button" aria-expanded="false" aria-controls="results-person-/g)).toHaveLength(3);
    // The detail is in the DOM but hidden until opened.
    expect(html).toMatch(/hidden=""[^>]*><p>Detay Ayşe Kaya<\/p>/);
    const shown = text(html);
    expect(shown).toContain("Ayşe Kaya Öz 4,0 Akran 3,2 Mentor 3,5 Genel puan 3,5");
    expect(shown).toContain("Burak Ateş Öz — Akran 2,8 Mentor — Hesaplanamadı");
    expect(shown).toContain("3 kişi");
    expect(shown).toContain("Tümünü aç");
    expect(shown).not.toContain("Filtreleri temizle");
  });

  it("filters from the address: name, status and type; says how many are shown", () => {
    const one = text(render("ara=cem"));
    expect(one).toContain("1 / 3 kişi gösteriliyor");
    expect(one).toContain("Cem Işık");
    expect(one).not.toContain("Ayşe Kaya Öz");
    expect(one).toContain("Filtreleri temizle");
    expect(text(render("durum=hesaplanamayan"))).toContain("1 / 3 kişi gösteriliyor");
    expect(text(render("tur=self"))).toContain("2 / 3 kişi gösteriliyor");
    // A chosen filter is highlighted on its menu button.
    expect(render("durum=hesaplanan")).toContain('data-active="true"');
    // Unknown values are ignored.
    expect(text(render("durum=xyz&tur=abc"))).toContain("3 kişi");
  });

  it("shows an empty state with Filtreleri temizle when nothing matches", () => {
    const shown = text(render("ara=zzz"));
    expect(shown).toContain("0 / 3 kişi gösteriliyor");
    expect(shown).toContain("Bu filtreye uyan kişi yok");
    expect(shown).toContain("Filtreleri temizle");
  });

  it("matchesFilters is case-insensitive in Turkish", () => {
    expect(matchesFilters(PEOPLE[2], { query: "IŞIK", status: "tum", type: "tum" })).toBe(true);
    expect(matchesFilters(PEOPLE[1], { query: "", status: "hesaplanan", type: "tum" })).toBe(false);
    expect(matchesFilters(PEOPLE[1], { query: "", status: "tum", type: "mentor" })).toBe(false);
  });
});

describe("results status stepper (Efe 23 Ara)", () => {
  it("marks the done steps with their date and approver, the next ones as waiting", () => {
    const steps = resultSteps({
      computedAt: "2026-12-22T23:38:00Z",
      approval: { approverName: "Ö. F. Demiral", approvedAt: "2026-12-22T23:40:00Z" },
      publishedAt: null,
    });
    expect(steps.map((step) => [step.key, step.done])).toEqual([
      ["computed", true],
      ["approved", true],
      ["published", false],
    ]);
    expect(steps[0].detail).toContain("23 Ara");
    expect(steps[0].detail).toContain("02:38");
    expect(steps[1].detail).toBe("Ö. F. Demiral · 23 Ara");
    const html = renderToStaticMarkup(<ResultsStatusStepper steps={steps} />);
    expect(html).toContain('aria-label="Sonuç durumu"');
    expect(html.match(/data-done="true"/g)).toHaveLength(2);
    expect(html).toContain("(bekliyor)");
    // Vertical on phones, a row from sm up.
    expect(html).toMatch(/data-results-stepper="" class="flex flex-col[^"]*sm:flex-row/);
  });
});
