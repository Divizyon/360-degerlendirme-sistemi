import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import type { AssignedEvaluationItem } from "./assigned-evaluations";
import { ParticipantTaskList } from "./participant-task-list";
import { buildTaskPeriods, filterTasks, selectTaskPeriod } from "./participant-tasks";

function task(id: string, overrides: Partial<AssignedEvaluationItem> = {}): AssignedEvaluationItem {
  return {
    id,
    rateeName: "Elif Şahin",
    relation: "teammate",
    relationLabel: "Akran değerlendirmesi",
    periodId: "open",
    periodTitle: "SPR-01",
    periodStatus: "active",
    periodStartsAt: null,
    periodEndsAt: "2026-12-31T20:59:00Z",
    completedAt: null,
    status: "assigned",
    statusLabel: "Bekliyor",
    progress: null,
    ...overrides,
  };
}

const closed = { periodId: "old", periodTitle: "SPR-04", periodStatus: "closed", periodEndsAt: "2026-12-14T20:59:00Z" } as const;

describe("buildTaskPeriods", () => {
  it("puts the open period that needs work first, then closed ones", () => {
    const periods = buildTaskPeriods([
      task("1", { ...closed, status: "submitted" }),
      task("2", { periodId: "done", periodEndsAt: "2026-12-25T20:59:00Z", status: "submitted" }),
      task("3"),
    ]);
    expect(periods.map(({ periodId, isOpen }) => [periodId, isOpen])).toEqual([
      ["open", true],
      ["done", true],
      ["old", false],
    ]);
    expect(selectTaskPeriod(periods, "old")?.periodId).toBe("old");
    expect(selectTaskPeriod(periods, "baskasinin")?.periodId).toBe("open");
    expect(selectTaskPeriod([], null)).toBeNull();
  });
});

describe("filterTasks", () => {
  const items = [task("1"), task("2", { rateeName: "İrem Işık", status: "draft" }), task("3", { relation: "self", rateeName: "Deniz Aydın" })];
  const ids = (filter: Partial<Parameters<typeof filterTasks>[1]>) =>
    filterTasks(items, { status: "all", relation: "", search: "", ...filter }).map(({ id }) => id);

  it("filters by status, type and name with Turkish letters", () => {
    expect(ids({ status: "draft" })).toEqual(["2"]);
    expect(ids({ relation: "self" })).toEqual(["3"]);
    expect(ids({ search: " irem ı" })).toEqual(["2"]);
    expect(ids({ search: "öz değ" })).toEqual(["3"]);
    expect(ids({ search: "yok" })).toEqual([]);
  });
});

describe("ParticipantTaskList", () => {
  it("shows a card per form with the button for its status", () => {
    const html = renderToStaticMarkup(
      <ParticipantTaskList
        serverNow="2026-12-22T09:00:00Z"
        items={[
          task("1"),
          task("2", { status: "draft", statusLabel: "Devam ediyor (3/8 soru)" }),
          task("3", { status: "submitted", statusLabel: "Tamamlandı", relation: "member_to_program_team", rateeName: "Program Ekibi 1" }),
          task("4", { status: "not_completed", statusLabel: "Süresi geçti" }),
        ]}
      />,
    );
    expect(html).toContain('aria-label="Başla: Elif Şahin, Bekliyor"');
    expect(html).toContain("Devam et: Elif Şahin, Devam ediyor (3/8 soru)");
    expect(html).toContain("Görüntüle: Program Ekibi 1, Tamamlandı");
    expect(html).toContain("lucide-crown");
    expect(html).toContain("Süresi geçti (1)");
    // Süresi geçen forma bağlantı yoktur.
    expect(html).not.toContain('href="/degerlendirmeler/4"');
    expect(html).not.toContain("Geçmiş dönemler");
  });

  it("explains an empty list", () => {
    expect(renderToStaticMarkup(<ParticipantTaskList serverNow="2026-12-22T09:00:00Z" items={[]} />)).toContain("Henüz formun yok");
  });
});
