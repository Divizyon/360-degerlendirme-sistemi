import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { FormsSummary } from "./overview";
import { OverviewView } from "./overview-view";

const forms: FormsSummary = {
  total: 7,
  done: 1,
  left: 6,
  expired: 0,
  nextFormId: "a-7",
  otherLeft: 0,
  percent: 14,
  headline: "6 formun kaldı, 9 gün var",
  description: "SPR-01",
  calendar: { percent: 23, todayLabel: "Bugün, 22 Ara", startLabel: "20 Ara başladı", endLabel: "31 Ara kapanıyor" },
  types: [{ relation: "teammate", label: "Akran", done: 1, total: 3 }],
};
const point = (id: string, score: number, change: number | null) => ({ periodId: id, title: `${id} – Günlük`, score, previous: change === null ? null : score - change, change });

describe("OverviewView", () => {
  it("shows the remaining forms, the score line and a comment", () => {
    const html = renderToStaticMarkup(
      <OverviewView
        forms={{ ok: true, data: forms }}
        trend={{ ok: true, data: [point("SPR-00", 3.8, null), point("SPR-04", 4, 0.2)] }}
        comment={{ periodId: "SPR-04", text: "Net anlatıyor", author: "Akran · anonim", competency: "Kendi işin" }}
        news={<p>Haber</p>}
      />,
    );
    expect(html).toContain("6 formun kaldı, 9 gün var");
    expect(html).toContain("1/3");
    // Efe (23 Ara): the main button opens the form left to fill; each type bar has its fixed colour.
    expect(html).toMatch(/href="\/degerlendirmeler\/a-7"[^>]*>Kalan formu doldur</);
    expect(html).toContain("var(--chart-peer)");
    expect(html).not.toContain("Ne yapman lazım");
    expect(html).toContain("Genel puanların: SPR-00 – Günlük 3,8, SPR-04 – Günlük 4,0");
    // Kartta puanı yazan dönem açılır (Sonuçlarım kendi başına en son yayımlananı açar).
    expect(html).toContain('href="/sonuclarim?donem=SPR-04"');
    expect(html).toContain("+0,2");
    expect(html).toContain("Akran · anonim");
    expect(html).toContain('href="/sonuclarim?donem=SPR-04&amp;gorunum=yorumlar"');
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("explains what will appear when there is no form, result or news yet", () => {
    const html = renderToStaticMarkup(
      <OverviewView forms={{ ok: true, data: null }} trend={{ ok: true, data: [] }} comment={null} news={null} />,
    );
    expect(html).toContain("Şu an doldurman gereken form yok");
    expect(html).toContain("İlk puanın, sonuçların yayımlanınca burada görünür.");
    expect(html).toContain("Yeni bir haber yok.");
    expect(html).not.toContain("Yorumları gör");
  });

  it("keeps the other cards when one part cannot be read", () => {
    const html = renderToStaticMarkup(
      <OverviewView
        forms={{ ok: false, message: "Görevler yüklenemedi." }}
        trend={{ ok: true, data: [point("SPR-04", 4, null)] }}
        comment={null}
        news={null}
      />,
    );
    expect(html).toContain("Görevler yüklenemedi.");
    expect(html).toContain("Gelişim çizgin ikinci sonucunla başlar.");
  });
});
