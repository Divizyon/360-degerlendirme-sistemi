import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { FormsSummary } from "./overview";
import { OverviewView } from "./overview-view";

const forms: FormsSummary = {
  total: 7,
  done: 1,
  left: 6,
  expired: 0,
  otherLeft: 0,
  percent: 14,
  headline: "6 formun kaldı",
  periodTitle: "SPR-01",
  daysLabel: "9 gün var",
  deadlineLabel: "Son gün: 31 Aralık, 23:59",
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
    expect(html).toContain("6 formun kaldı");
    expect(html).toContain("1/3");
    // Efe (23 Ara, "A4"): one filled "Bütün formlar" button, a thin bar with the big share, count and last day.
    expect(html).toMatch(/href="\/degerlendirmelerim"[^>]*>Bütün formlar</);
    expect(html).not.toContain("Kalan formu doldur");
    expect(html).toContain("%14");
    expect(html).toContain("1/7 form tamam");
    expect(html).toMatch(/<b[^>]*>9 gün var<\/b> · Son gün: 31 Aralık, 23:59/);
    expect(html).toContain("overview-meter-rise");
    // Each type bar has its fixed colour.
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

  it("keeps both rows the same height without empty bands and drops the program name (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(
      <OverviewView
        forms={{ ok: true, data: { ...forms, periodTitle: "360° Değerlendirme · 2026 Güz Dönemi" } }}
        trend={{ ok: true, data: [point("360° Değerlendirme · S1", 3.8, null), point("360° Değerlendirme · S2", 4, 0.2)] }}
        comment={null}
        news={null}
      />,
    );
    expect(html).toContain('class="grid gap-5 lg:grid-cols-[1.55fr_1fr]"');
    expect(html).toContain("min-h-28 flex-1");
    expect(html).toContain("2026 Güz Dönemi");
    expect(html).toContain("Son genel puanın, S2 – Günlük");
    expect(html).not.toMatch(/>360° Değerlendirme · /);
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
