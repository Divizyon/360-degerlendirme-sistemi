import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({ deletePersonAction: vi.fn() }));

import { formatDay, PersonDetailView } from "./person-detail-view";
import type { PersonDetail } from "./roster";

function textOf(html: string): string {
  return html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

const detail: PersonDetail = {
  person: {
    id: "u08",
    name: "Zeynep",
    surname: "Sınamaoğlu",
    email: "tribe-08@example.com",
    isActive: true,
    squadRole: "engineering",
  },
  kind: "katilimci",
  title: null,
  squads: [{ name: "Divizyon Günlüğü", joinedOn: "2026-11-17" }],
  squadRole: "engineering",
  sprints: ["Sprint 3"],
  assignmentCounts: { asRater: 4, asRatee: 6 },
};

describe("PersonDetailView", () => {
  it("shows the person's information, sprints and evaluation counts", () => {
    const html = renderToStaticMarkup(<PersonDetailView detail={detail} canEdit canDelete />);
    const text = textOf(html);
    expect(html).toContain('href="/katilimcilar"');
    expect(text).toContain("Zeynep Sınamaoğlu");
    expect(text).toContain("ZS");
    expect(text).toContain("Katılımcı");
    expect(text).toContain("E-posta tribe-08@example.com");
    expect(text).toContain("Squad Divizyon Günlüğü");
    expect(text).toContain("Rol Engineering");
    expect(text).toContain(`Katılım tarihi ${formatDay("2026-11-17")}`);
    expect(text).toContain("Durum Aktif");
    expect(text).toContain("Sprint 3");
    expect(text).toContain("Değerlendirdiği 4");
    expect(text).toContain("Değerlendirildiği 6");
    expect(html).toContain('href="/katilimcilar/u08/duzenle"');
    expect(text).toContain("Sil");
  });

  it("hides Sil on one's own page and shows the program team title", () => {
    const html = renderToStaticMarkup(
      <PersonDetailView
        detail={{ ...detail, kind: "program_ekibi", title: "Tribe Lead · Teknik Liderlik", squads: [], squadRole: null, sprints: [] }}
        canEdit
        canDelete={false}
        notice="Değişiklikler kaydedildi."
      />,
    );
    const text = textOf(html);
    expect(text).not.toMatch(/\bSil\b/);
    expect(text).toContain("Unvan Tribe Lead · Teknik Liderlik");
    expect(text).toContain("Squad — Rol —");
    expect(text).toContain("Sprint üyeliği yok.");
    expect(text).toContain("Değişiklikler kaydedildi.");
  });

  it("formats days in Turkish", () => {
    expect(formatDay("2026-11-17")).toMatch(/17 Kas 2026/);
    expect(formatDay("bozuk")).toBe("bozuk");
  });
});
