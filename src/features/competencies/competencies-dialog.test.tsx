import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));

import { CompetenciesDialog, CompetenciesDialogBody } from "./competencies-dialog";
import type { CompetencyItem } from "./schemas";

const ITEMS: CompetencyItem[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "İletişim",
    type: "common",
    description: "Fikirlerini açık ifade eder.",
    isActive: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Sistem tasarımı",
    type: "domain_specific",
    description: null,
    isActive: false,
  },
];

describe("CompetenciesDialog", () => {
  it("renders the Yetkinlikler trigger button", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialog initialCompetencies={ITEMS} canCreate canUpdate />,
    );
    expect(html).toContain("Yetkinlikler");
  });
});

describe("CompetenciesDialogBody", () => {
  it("shows competencies with type/status badges, description, and action buttons", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialogBody competencies={ITEMS} canCreate canUpdate />,
    );
    expect(html).toContain("1 aktif · 1 pasif");
    expect(html).toContain("Yeni yetkinlik");
    expect(html).toContain("İletişim");
    expect(html).toContain("Ortak");
    expect(html).toContain("Aktif");
    expect(html).toContain("Fikirlerini açık ifade eder.");
    expect(html).toContain("Sistem tasarımı");
    expect(html).toContain("Alana özgü");
    expect(html).toContain("Pasif");
    expect(html).toContain("Düzenle");
    expect(html).toContain("Pasife al");
    expect(html).toContain("Aktifleştir");
  });

  it("hides create and edit/toggle buttons when permissions are missing", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialogBody competencies={ITEMS} canCreate={false} canUpdate={false} />,
    );
    expect(html).not.toContain("Yeni yetkinlik");
    expect(html).not.toContain("Düzenle");
    expect(html).not.toContain("Pasife al");
    expect(html).not.toContain("Aktifleştir");
  });

  it("renders empty state when there are no competencies", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialogBody competencies={[]} canCreate canUpdate />,
    );
    expect(html).toContain("0 aktif · 0 pasif");
    expect(html).toContain("Henüz yetkinlik yok");
  });

  it("renders error message when loadError is provided", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialogBody
        competencies={[]}
        loadError="Yetkinlikler yüklenemedi. Lütfen sayfayı yenileyin."
        canCreate
        canUpdate
      />,
    );
    expect(html).toContain("Yetkinlik listesi okunamadı");
    expect(html).toContain("Yetkinlikler yüklenemedi. Lütfen sayfayı yenileyin.");
  });
});
