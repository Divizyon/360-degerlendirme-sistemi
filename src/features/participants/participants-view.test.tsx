import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/katilimcilar",
  useRouter: () => ({ replace: vi.fn() }),
}));

import { ParticipantsView, participantsDescription } from "./participants-view";
import type { Person, RosterData } from "./roster";

function textOf(html: string): string {
  return html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

function person(n: number, name: string, surname: string, extra: Partial<Person> = {}): Person {
  const id = String(n).padStart(2, "0");
  return { id: `u${id}`, name, surname, email: `tribe-${id}@example.com`, isActive: true, squadRole: null, ...extra };
}

const data: RosterData = {
  squads: [
    { id: 1, key: "squad-01", name: "Divizyon Günlüğü" },
    { id: 2, key: "squad-02", name: "360° Değerlendirme" },
  ],
  people: [
    person(1, "Şükran", "Deneme", { squadRole: "product_owner" }),
    person(4, "Ahmet", "Örnek", { squadRole: "tech_lead", isActive: false }),
    person(0, "Ömer Faruk", "Testoğlu"),
    person(91, "Ali", "Mentor"),
  ],
  memberships: [
    { squadId: 1, userId: "u01", memberRole: "uye" },
    { squadId: 1, userId: "u04", memberRole: "uye" },
    { squadId: 2, userId: "u91", memberRole: "mentor" },
  ],
  roles: [
    { userId: "u00", role: "program_ekibi" },
    { userId: "u91", role: "mentor" },
  ],
};

const noFilters = { kind: null, query: "", showInactive: false };

describe("ParticipantsView", () => {
  it("shows the title and counts from data", () => {
    expect(participantsDescription(data)).toBe("2 squad · 2 katılımcı · toplam 4 kişi");
    const text = textOf(renderToStaticMarkup(<ParticipantsView data={data} filters={noFilters} />));
    expect(text).toContain("Katılımcılar");
    expect(text).toContain("2 squad · 2 katılımcı · toplam 4 kişi");
  });

  it("renders one flat table sorted by name, no squad sections; names link to the person", () => {
    const html = renderToStaticMarkup(
      <ParticipantsView data={data} filters={{ ...noFilters, showInactive: true }} />,
    );
    const text = textOf(html);
    expect(text).toContain("Ad soyad Tür Squad Rol Durum");
    expect(html).not.toContain('data-slot="section-card"');
    const order = ["Ahmet Örnek", "Ali Mentor", "Ömer Faruk Testoğlu", "Şükran Deneme"].map((n) => text.indexOf(n));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain("Ahmet Örnek Katılımcı Divizyon Günlüğü Tech Lead Pasif");
    expect(text).toContain("Ali Mentor Mentor 360° Değerlendirme — Aktif");
    expect(text).toContain("Ömer Faruk Testoğlu Tribe Lead · Teknik Liderlik Program ekibi — — Aktif");
    expect(html).toContain('href="/katilimcilar/u04"');
    expect(html).toContain('href="/katilimcilar/u91"');
  });

  it("hides passive people by default and offers the Pasifleri göster toggle", () => {
    const html = renderToStaticMarkup(<ParticipantsView data={data} filters={noFilters} />);
    const text = textOf(html);
    expect(text).not.toContain("Ahmet Örnek");
    expect(text).toContain("Tümü 3 Katılımcılar 1");
    expect(html).toContain('href="/katilimcilar?pasif=1"');
    expect(text).toContain("Pasifleri göster");
  });

  it("shows the deleted notice", () => {
    const text = textOf(
      renderToStaticMarkup(<ParticipantsView data={data} filters={noFilters} notice="Kişi silindi." />),
    );
    expect(text).toContain("Kişi silindi.");
  });

  it("shows kind tabs with counts and marks the chosen one", () => {
    const html = renderToStaticMarkup(
      <ParticipantsView data={data} filters={{ kind: "katilimci", query: "", showInactive: true }} />,
    );
    const text = textOf(html);
    expect(text).toContain("Tümü 4 Katılımcılar 2 Program ekibi 1 Direktörler 0 Mentorlar 1");
    const chosenTab = html.match(/<a[^>]*href="\/katilimcilar\?tur=katilimci&amp;pasif=1"[^>]*>/)?.[0] ?? "";
    expect(chosenTab).toContain('aria-current="page"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(text).not.toContain("Ali Mentor Mentor");
    expect(text).toContain("2 / 4 kişi gösteriliyor.");
    expect(html).toContain('name="tur" value="katilimci"');
  });

  it("shows an empty state when nothing matches", () => {
    const text = textOf(
      renderToStaticMarkup(<ParticipantsView data={data} filters={{ kind: null, query: "zzz", showInactive: false }} />),
    );
    expect(text).toContain("Eşleşen kişi yok");
  });

  it("shows Kişi ekle only when the person may add", () => {
    const withButton = renderToStaticMarkup(<ParticipantsView data={data} filters={noFilters} canAdd />);
    expect(withButton).toContain('href="/katilimcilar/yeni"');
    expect(textOf(withButton)).toContain("Kişi ekle");
    const without = renderToStaticMarkup(<ParticipantsView data={data} filters={noFilters} />);
    expect(without).not.toContain('href="/katilimcilar/yeni"');
  });
});

describe("whole row opens the person's page (EK 4)", () => {
  it("each row has one link to /katilimcilar/<id> stretched over the row", () => {
    const html = renderToStaticMarkup(<ParticipantsView data={data} filters={{ ...noFilters, showInactive: true }} />);
    const rows = html.match(/<tr[^>]*data-person-row[^>]*>[\s\S]*?<\/tr>/g) ?? [];
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row).toMatch(/^<tr[^>]*class="[^"]*\brelative\b[^"]*\bcursor-pointer\b/);
      const links = row.match(/<a [^>]*>/g) ?? [];
      expect(links).toHaveLength(1);
      expect(links[0]).toMatch(/href="\/katilimcilar\/u\d+"/);
      expect(links[0]).toContain("after:absolute");
      expect(links[0]).toContain("after:inset-0");
    }
    const ahmetRow = rows.find((row) => row.includes("Ahmet"));
    expect(ahmetRow).toContain('href="/katilimcilar/u04"');
  });
});
