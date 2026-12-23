import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { InventoryResultsView } from "./inventory-results-view";
import { inventoryAnswersHref, inventoryPersonHref } from "./inventory-people-card";
import type { InventoryResultsData } from "./load-inventory-results";
import { ResultsScopeSelectors } from "./results-mode-switch";

const PERSON = {
  key: "p1:1",
  participantId: "2990d528-23a1-4e7e-a88c-bee6f528dca0",
  name: "Ada Bir",
  teamId: 1,
  teamName: "Ekip Bir",
  status: "compared" as const,
  sprintId: 122,
  baseline: 2,
  end: 2.6,
  gap: 0.6,
};

const data = (audience: "program" | "director"): InventoryResultsData => ({
  audience,
  iterations: [{ id: 97, name: "2026 Güz" }],
  sprints: [{ id: 122, name: "Sprint 1", dateLabel: "3 Ara", iterationId: 97, teamIds: [1] }],
  teams: [{ id: 1, name: "Ekip Bir" }],
  selectedSprint: null,
  selectedTeamId: null,
  iterationId: 97,
  iterationName: "2026 Güz",
  scopeLabel: "Program geneli · 2026 Güz",
  inventory: {
    overall: { baseline: 2, end: 2.6, gap: 0.6, personCount: 2, comparedCount: 1 },
    sections: [{ section: "İletişim", baseline: 2, end: 2.6, gap: 0.6 }],
    teams: [
      {
        teamId: 1,
        teamName: "Ekip Bir",
        personCount: 2,
        overall: { baseline: 2, end: 2.6, gap: 0.6 },
        sections: [{ section: "İletişim", baseline: 2, end: 2.6, gap: 0.6 }],
      },
    ],
    people:
      audience === "program"
        ? [PERSON, { ...PERSON, key: "p2:1", participantId: "p2", name: "Can İki", status: "no_end", sprintId: null, end: null, gap: null }]
        : null,
  },
});

describe("InventoryResultsView", () => {
  it("program ekibi: ortalamalar, bölüm ve ekip tabloları, kişi listesi", () => {
    const html = renderToStaticMarkup(<InventoryResultsView data={data("program")} />);
    expect(html).toContain("Başlangıç envanteri ortalaması");
    expect(html).toContain("2,0");
    expect(html).toContain("+0,6");
    expect(html).toContain("İletişim");
    expect(html).toContain("2,0 → 2,6");
    expect(html).toContain("Kişi bazında");
    expect(html).toContain("Bitiş envanteri sonucu yok");
    expect(html).toContain("Cevaplar");
    expect(html).toContain(
      'href="/sonuclar/ekipler/kisi/2990d528-23a1-4e7e-a88c-bee6f528dca0?sprint=122&amp;sekme=envanter"',
    );
    // Sprinti olmayan kişi bağlantısız.
    expect(html).not.toContain("/sonuclar/ekipler/kisi/p2");
  });

  it("başlık Envanter sonuçları; başlık satırında Sprint sonuçları bağlantısı ve seçiciler, Sonuç türü barı yok (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(
      <InventoryResultsView data={data("program")} selectors={<div data-slot="results-scope-selectors" />} />,
    );
    expect(html).toMatch(/<h1[^>]*>Envanter sonuçları<\/h1>/);
    expect(html).toMatch(/href="\/sonuclar\/ekipler\?iterasyon=97"[^>]*>Sprint sonuçları/);
    expect(html).toContain('data-slot="results-scope-selectors"');
    // Seçiciler başlığın ardından gelir (başlığın üstünde bar yok).
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('data-slot="results-scope-selectors"'));
    expect(html).not.toContain("Sonuç türü");

    const empty = renderToStaticMarkup(
      <InventoryResultsView data={{ ...data("program"), inventory: null }} selectors={<div data-slot="results-scope-selectors" />} />,
    );
    expect(empty).toMatch(/<h1[^>]*>Envanter sonuçları<\/h1>/);
    expect(empty).toContain('data-slot="results-scope-selectors"');
  });

  it("direktör: kişi listesi, adlar ve ortalamalar kutusu yok", () => {
    const html = renderToStaticMarkup(<InventoryResultsView data={data("director")} />);
    expect(html).not.toContain("Kişi ya da ekip ara");
    expect(html).not.toContain("Ada Bir");
    expect(html).toContain("ortalamaları gösterilir");
    expect(html).not.toContain("yalnızca <b>ortalamalar</b>");
    expect(html).toContain("Ekip Bir");
  });

  it("veri yoksa Envanter sonucu yok", () => {
    const html = renderToStaticMarkup(
      <InventoryResultsView data={{ audience: "program", iterations: [], sprints: [], teams: [], selectedSprint: null, selectedTeamId: null, iterationId: null, iterationName: "", scopeLabel: "Program geneli", inventory: null }} />,
    );
    expect(html).toContain("Envanter sonucu yok");
  });

  it("kişi bağlantısı Envanter sekmesini açar", () => {
    expect(inventoryPersonHref({ participantId: "x", sprintId: 5 })).toBe("/sonuclar/ekipler/kisi/x?sprint=5&sekme=envanter");
    expect(inventoryPersonHref({ participantId: "x", sprintId: null })).toBeNull();
    expect(inventoryAnswersHref({ participantId: "x", teamId: 1 }, 97)).toBe(
      "/sonuclar/ekipler?gorunum=envanter&iterasyon=97&squad=1&katilimci=x",
    );
    expect(inventoryAnswersHref({ participantId: "x", teamId: 1 }, 97, 122)).toBe(
      "/sonuclar/ekipler?gorunum=envanter&iterasyon=97&squad=1&katilimci=x&sprint=122",
    );
  });
});
describe("ResultsScopeSelectors", () => {
  const iterations = [
    { id: 97, name: "2026 Güz Dönemi" },
    { id: 90, name: "2026 Bahar Dönemi" },
  ];
  const sprints = [
    { id: 236, name: "Sprint 2", dateLabel: "18 Ara", iterationId: 97, teamIds: [2] },
    { id: 122, name: "Sprint 1", dateLabel: "3 Ara", iterationId: 97, teamIds: [1, 2] },
    { id: 80, name: "Bahar sprinti", dateLabel: "1 Mar", iterationId: 90, teamIds: [1] },
  ];
  const teams = [
    { id: 1, name: "Marketplace" },
    { id: 2, name: "Program İzleme" },
  ];

  it("Sonuç türü sekmeleri yok; seçenek yoksa hiçbir şey çizilmez (Efe, 23 Ara)", () => {
    expect(renderToStaticMarkup(<ResultsScopeSelectors current="envanter" iterationId={97} sprintId={122} teamId={2} />)).toBe("");
    const html = renderToStaticMarkup(<ResultsScopeSelectors current="envanter" iterations={iterations} iterationId={97} />);
    expect(html).not.toContain("Sonuç türü");
    expect(html).not.toContain("Sprint sonuçları");
    expect(html).not.toContain("Envanter sonuçları");
    expect(html).toContain("Dönem");
  });

  it("sıra Dönem → Sprint → Ekip; sprintler döneme, ekipler sprinte göre süzülür, ilk ekip seçeneği Tüm ekipler", () => {
    const html = renderToStaticMarkup(
      <ResultsScopeSelectors current="envanter" iterations={iterations} sprints={sprints} teams={teams} iterationId={97} sprintId={122} />,
    );
    expect(html.indexOf("Dönem")).toBeLessThan(html.indexOf(">Sprint<"));
    expect(html.indexOf(">Sprint<")).toBeLessThan(html.indexOf(">Ekip<"));
    expect(html).not.toContain("Bahar sprinti");
    expect(html).not.toContain("Tüm sprintler");
    expect(html).toContain("Tüm ekipler");
    expect(html.indexOf("Tüm ekipler")).toBeLessThan(html.indexOf("Marketplace"));
    expect(html).toContain('href="/sonuclar/ekipler?gorunum=envanter&amp;iterasyon=97&amp;sprint=122&amp;ekip=2"');
    // Dönem değişince sprint ve ekip düşer.
    expect(html).toContain('href="/sonuclar/ekipler?gorunum=envanter&amp;iterasyon=90"');
  });

  it("sprint değişince ekip yeni sprintte varsa korunur; sekme korunur", () => {
    const html = renderToStaticMarkup(
      <ResultsScopeSelectors
        current="sprint"
        iterations={iterations}
        sprints={sprints}
        teams={teams}
        iterationId={97}
        sprintId={122}
        teamId={1}
        extra={[["sekme", "kisiler"]]}
      />,
    );
    // Sprint 2'de ekip 1 yok: Tüm ekipler.
    expect(html).toContain('href="/sonuclar/ekipler?iterasyon=97&amp;sprint=236&amp;sekme=kisiler"');
    expect(html).toContain('href="/sonuclar/ekipler?iterasyon=97&amp;sprint=122&amp;ekip=1&amp;sekme=kisiler"');
    expect(html).toContain('href="/sonuclar/ekipler?iterasyon=90&amp;sekme=kisiler"');
    // Görünüm geçişi (Sonuç türü sekmeleri) artık yok.
    expect(html).not.toContain("gorunum=envanter");
  });

  it("#236'nın tarayıcı sekmeleri (Sonuç türü) yok; yalnız seçiciler, seçici yoksa hiçbir şey çizilmez (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(<ResultsScopeSelectors current="sprint" iterations={iterations} iterationId={97} />);
    expect(html).toContain('data-slot="results-scope-selectors"');
    expect(html).not.toContain("data-browser-tab");
    expect(html).not.toContain("Sonuç türü");
    expect(renderToStaticMarkup(<ResultsScopeSelectors current="envanter" />)).toBe("");
  });
});
