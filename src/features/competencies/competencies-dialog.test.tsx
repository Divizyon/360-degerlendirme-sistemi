import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({
  createCompetencyAction: vi.fn(),
  updateCompetencyAction: vi.fn(),
  setCompetencyActiveAction: vi.fn(),
  deleteCompetencyAction: vi.fn(),
}));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({
    open,
    disablePointerDismissal,
    children,
  }: {
    open?: boolean;
    disablePointerDismissal?: boolean;
    children: ReactNode;
  }) =>
    open ? (
      <div
        data-mock-dialog="open"
        data-disable-pointer-dismissal={disablePointerDismissal ? "true" : "false"}
      >
        {children}
      </div>
    ) : null,
  DialogPopup: ({
    role,
    children,
  }: {
    role?: string;
    showCloseButton?: boolean;
    className?: string;
    children: ReactNode;
  }) => (
    <div data-mock-popup="" role={role ?? "dialog"}>
      {children}
    </div>
  ),
  DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  DialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { CompetenciesDialog } from "./competencies-dialog";
import type { CompetencyListItem } from "./competencies";

const ITEMS: CompetencyListItem[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    code: "YT-01",
    name: "İletişim",
    type: "common",
    description: "Açık ve zamanında iletişim kurar.",
    isActive: true,
    createdAt: "2026-12-18T15:00:00Z",
    questionCount: 2,
    bankQuestionCount: 2,
    periodQuestionCount: 1,
    periodUsageCount: 1,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    code: "YT-02",
    name: "Teknik Derinlik",
    type: "domain_specific",
    description: null,
    isActive: false,
    createdAt: "2026-12-19T15:00:00Z",
    questionCount: 0,
    bankQuestionCount: 0,
    periodQuestionCount: 0,
    periodUsageCount: 0,
  },
];

describe("CompetenciesDialog", () => {
  it("renders only the Yetkinlikler button when closed", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialog items={ITEMS} canCreate canEdit canDelete />,
    );
    expect(html).toContain(">Yetkinlikler</button>");
    expect(html).not.toContain('data-mock-dialog="open"');
  });

  it("opens immediately with defaultOpen and lists name, type, description, status and actions", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialog items={ITEMS} canCreate canEdit canDelete defaultOpen />,
    );
    expect(html).toContain('data-mock-dialog="open"');
    expect(html).toContain("Yeni yetkinlik");
    expect(html).toContain("İletişim");
    expect(html).toContain("Ortak yetkinlik");
    expect(html).toContain("Açık ve zamanında iletişim kurar.");
    expect(html).toContain("Aktif");
    expect(html).toContain("3 soruda kullanılıyor");
    expect(html).toContain("Teknik Derinlik");
    expect(html).toContain("Alana özgü yetkinlik");
    expect(html).toContain("Pasif");
    expect(html).toContain('aria-label="Düzenle: İletişim"');
    expect(html).toContain('aria-label="Pasif yap: İletişim"');
    expect(html).toContain('aria-label="Aktif yap: Teknik Derinlik"');
    expect(html).toContain('aria-label="Sil: İletişim"');
  });

  it("hides create, edit, toggle and delete buttons without permissions", () => {
    const html = renderToStaticMarkup(
      <CompetenciesDialog items={ITEMS} canCreate={false} canEdit={false} canDelete={false} defaultOpen />,
    );
    expect(html).not.toContain("Yeni yetkinlik");
    expect(html).not.toContain("Düzenle:");
    expect(html).not.toContain("Pasif yap:");
    expect(html).not.toContain("Sil:");
  });
});
