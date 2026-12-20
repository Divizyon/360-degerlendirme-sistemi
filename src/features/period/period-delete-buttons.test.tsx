// Task 048 (+ EK 1, local prototype): "Sil" on the period page and on the
// sprint page squad cards. The dialog button is replaced by a stub that shows
// the props the pages pass; delete-period-navigate-button is rendered for real
// at the end.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/donemler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({ deletePeriodAction: vi.fn() }));
vi.mock("./extend-period-button", () => ({ ExtendPeriodButton: () => null }));
vi.mock("./close-period-button", () => ({ ClosePeriodButton: () => null }));

type StubProps = {
  periodName: string;
  afterDelete: { href: string } | "refresh";
  strongConfirm?: { name: string; impact: { assignmentCount: number; answeredCount: number } };
};
vi.mock("./delete-period-navigate-button", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DeletePeriodNavigateButton: ({ periodName, afterDelete, strongConfirm }: StubProps) => (
    <button
      data-testid="delete"
      data-name={periodName}
      data-after={afterDelete === "refresh" ? "refresh" : afterDelete.href}
      data-strong={
        strongConfirm
          ? `${strongConfirm.name}|${strongConfirm.impact.assignmentCount}|${strongConfirm.impact.answeredCount}`
          : "none"
      }
    >
      Sil
    </button>
  ),
}));

import type { PeriodListItem } from "./load-period-list";
import type { PeriodDetailData } from "./period-detail-data";
import { PeriodDetailView } from "./period-detail-view";
import { buildSquadCards } from "./period-groups";
import { SprintPageView } from "./sprint-page-view";

const deleteButtons = (html: string) => html.match(/<button data-testid="delete"[^>]*>/g) ?? [];

function detail(status: PeriodDetailData["period"]["status"], canDeletePeriods?: boolean): PeriodDetailData {
  return {
    period: {
      id: "p1",
      title: null,
      sprintId: 3,
      sprintName: "Sprint 3",
      teamName: "Mobil",
      teamId: 9,
      iteration: { id: 5, name: "Güz 2026 Dönemi" },
      startsAt: "2026-12-01T06:00:00Z",
      endsAt: "2026-12-05T14:00:00Z",
      originalEndsAt: "2026-12-05T14:00:00Z",
      source: "system",
      status,
    },
    assignments: [
      { id: "a1", raterId: "u1", raterName: "Ali Can", rateeId: "u1", rateeName: "Ali Can", raterType: "self", status: "completed", displayStatus: "completed", durationMs: null },
      { id: "a2", raterId: "u2", raterName: "Cem Su", rateeId: "u1", rateeName: "Ali Can", raterType: "teammate", status: "draft", displayStatus: "draft", durationMs: null },
      { id: "a3", raterId: "u3", raterName: "Ece Ak", rateeId: "u1", rateeName: "Ali Can", raterType: "teammate", status: "pending", displayStatus: "pending", durationMs: null },
    ],
    canUpdatePeriods: true,
    canDeletePeriods,
  };
}

const renderDetail = (data: PeriodDetailData) =>
  renderToStaticMarkup(<PeriodDetailView {...data} tab="degerlendirmeler" />);

describe("PeriodDetailView · Sil", () => {
  it("shows Sil on a draft with the simple dialog, then goes back to the iteration's list", () => {
    const buttons = deleteButtons(renderDetail(detail("draft", true)));
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toContain('data-name="Sprint 3 · Mobil dönemi"');
    expect(buttons[0]).toContain('data-after="/donemler?donem=5"');
    expect(buttons[0]).toContain('data-strong="none"');
  });

  it.each(["active", "closed", "published"] as const)(
    "shows Sil on a %s period with the strong confirmation and real counts",
    (status) => {
      const buttons = deleteButtons(renderDetail(detail(status, true)));
      expect(buttons).toHaveLength(1);
      // Name to type = page heading; 3 tasks, 2 with answers (completed + draft).
      expect(buttons[0]).toContain('data-strong="Mobil|3|2"');
    },
  );

  it.each([false, undefined])("shows no Sil without the delete permission (%s)", (canDelete) => {
    expect(deleteButtons(renderDetail(detail("draft", canDelete)))).toHaveLength(0);
    expect(deleteButtons(renderDetail(detail("active", canDelete)))).toHaveLength(0);
  });
});

function item(overrides: Partial<PeriodListItem>): PeriodListItem {
  return {
    id: "p",
    sprintId: 3,
    sprintName: "Sprint 3",
    teamName: "Squad",
    teamId: 1,
    startsAt: "2026-12-21T06:00:00Z",
    endsAt: "2026-12-25T20:59:00Z",
    originalEndsAt: "2026-12-25T20:59:00Z",
    source: "system",
    status: "active",
    ...overrides,
  };
}

const PERIODS = [
  item({ id: "s3-gunluk", teamId: 1, teamName: "Divizyon Günlüğü" }),
  item({ id: "s3-pi", teamId: 4, teamName: "Program İzleme", status: "draft" }),
];

function renderSprint(canDeletePeriods?: boolean) {
  return renderToStaticMarkup(
    <SprintPageView
      sprint={{ id: 3, name: "Sprint 3" }}
      iteration={{ id: 7, name: "Güz 2026 Dönemi" }}
      row={null}
      cards={buildSquadCards(PERIODS, 3, undefined)}
      canManage
      canDeletePeriods={canDeletePeriods}
      deleteImpactByPeriodId={{ "s3-gunluk": { assignmentCount: 200, answeredCount: 120 } }}
    />,
  );
}

describe("SprintPageView · Sil", () => {
  it("shows Sil on every card; the page refreshes after; a started one needs the strong confirmation", () => {
    const buttons = deleteButtons(renderSprint(true));
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('data-name="Divizyon Günlüğü dönemi"');
    expect(buttons[0]).toContain('data-after="refresh"');
    expect(buttons[0]).toContain('data-strong="Divizyon Günlüğü|200|120"');
    expect(buttons[1]).toContain('data-name="Program İzleme dönemi"');
    expect(buttons[1]).toContain('data-strong="none"');
  });

  it("shows no Sil without the delete permission", () => {
    expect(deleteButtons(renderSprint(false))).toHaveLength(0);
    expect(deleteButtons(renderSprint())).toHaveLength(0);
  });
});
