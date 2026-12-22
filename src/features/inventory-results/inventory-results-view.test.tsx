import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { InventoryResultsView } from "./inventory-results-view";
import { inventoryAnswersHref, inventoryPersonHref } from "./inventory-people-card";
import type { InventoryResultsData } from "./load-inventory-results";
import { ResultsModeSwitch } from "./results-mode-switch";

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
  sprints: [{ id: 122, name: "Ekip Bir", dateLabel: "3 Ara", iterationId: 97, teamIds: [1] }],
  selectedSprint: null,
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

  it("direktör: kişi listesi ve adlar yok, yalnız ortalamalar notu", () => {
    const html = renderToStaticMarkup(<InventoryResultsView data={data("director")} />);
    expect(html).not.toContain("Kişi ya da ekip ara");
    expect(html).not.toContain("Ada Bir");
    expect(html).toContain("ortalamalar");
    expect(html).toContain("Ekip Bir");
  });

  it("veri yoksa Envanter sonucu yok", () => {
    const html = renderToStaticMarkup(
      <InventoryResultsView data={{ audience: "program", iterations: [], sprints: [], selectedSprint: null, iterationId: null, iterationName: "", scopeLabel: "Program geneli", inventory: null }} />,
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

describe("ResultsModeSwitch", () => {
  const iterations = [
    { id: 97, name: "2026 Güz Dönemi" },
    { id: 90, name: "2026 Bahar Dönemi" },
  ];
  const sprints = [
    { id: 123, name: "360° Değerlendirme", dateLabel: "3 Ara", iterationId: 97 },
    { id: 122, name: "Divizyon Günlüğü", dateLabel: "3 Ara", iterationId: 97 },
    { id: 80, name: "Bahar sprinti", dateLabel: "1 Mar", iterationId: 90 },
  ];

  it("iki görünüm; seçili olan aria-current, görünüm değişince dönem ve sprint korunur", () => {
    const html = renderToStaticMarkup(<ResultsModeSwitch current="envanter" sprintId={122} iterationId={97} />);
    expect(html).toContain('aria-label="Sonuç türü"');
    expect(html).toMatch(/href="\/sonuclar\/ekipler\?iterasyon=97&amp;sprint=122"[^>]*>Sprint sonuçları/);
    expect(html).toMatch(
      /<a(?=[^>]*href="\/sonuclar\/ekipler\?gorunum=envanter&amp;iterasyon=97&amp;sprint=122")(?=[^>]*aria-current="page")[^>]*>Envanter sonuçları/,
    );
    expect(html).not.toMatch(/<a(?=[^>]*aria-current)[^>]*>Sprint sonuçları/);
  });

  it("sıra Dönem → Sprint; sprint listesi seçili döneme göre süzülür, envanterde ilk seçenek Tüm sprintler", () => {
    const html = renderToStaticMarkup(
      <ResultsModeSwitch current="envanter" iterations={iterations} sprints={sprints} sprintId={null} iterationId={97} />,
    );
    expect(html.indexOf("Dönem")).toBeLessThan(html.indexOf("Sprint<"));
    expect(html).toContain("Tüm sprintler · program geneli");
    expect(html.indexOf("Tüm sprintler")).toBeLessThan(html.indexOf("360° Değerlendirme"));
    expect(html).toContain('href="/sonuclar/ekipler?gorunum=envanter&amp;iterasyon=97&amp;sprint=123"');
    expect(html).not.toContain("Bahar sprinti");
    // Dönem seçenekleri envanterde dönemin program genelini açar.
    expect(html).toContain('href="/sonuclar/ekipler?gorunum=envanter&amp;iterasyon=90"');
  });

  it("sprint görünümünde Tüm sprintler yok; bağlantılar sekmeyi ve dönemi korur", () => {
    const html = renderToStaticMarkup(
      <ResultsModeSwitch
        current="sprint"
        iterations={iterations}
        sprints={sprints}
        sprintId={122}
        iterationId={97}
        sprintHref={(id, iteration) => `?sprint=${id}&sekme=kisiler&iterasyon=${iteration}`}
        iterationHref={(id) => `/sonuclar/ekipler?iterasyon=${id}&sekme=kisiler`}
      />,
    );
    expect(html).not.toContain("Tüm sprintler");
    expect(html).toContain('href="?sprint=123&amp;sekme=kisiler&amp;iterasyon=97"');
    expect(html).toContain('href="/sonuclar/ekipler?iterasyon=90&amp;sekme=kisiler"');
    expect(html).toContain('href="/sonuclar/ekipler?gorunum=envanter&amp;iterasyon=97&amp;sprint=122"');
  });
});
