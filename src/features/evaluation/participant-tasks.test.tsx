import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const address = { query: "" };
vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address.query),
}));

import type { AssignedEvaluationItem } from "./assigned-evaluations";
import { ParticipantTaskList } from "./participant-task-list";
import { buildTaskPeriods, busiestOpenPeriod, filterTasks, selectTaskPeriod } from "./participant-tasks";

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

  it("can start at the open period with the most waiting forms (mentor)", () => {
    const busy = { periodId: "busy", periodEndsAt: "2027-01-25T20:59:00Z" } as const;
    const periods = buildTaskPeriods([
      task("1"),
      task("2", busy),
      task("3", { ...busy, status: "draft" }),
      task("4", { ...closed, status: "not_completed" }),
    ]);
    expect(periods[0]?.periodId).toBe("open");
    expect(busiestOpenPeriod(periods)?.periodId).toBe("busy");
    expect(selectTaskPeriod(periods, null, busiestOpenPeriod(periods))?.periodId).toBe("busy");
    expect(selectTaskPeriod(periods, "open", busiestOpenPeriod(periods))?.periodId).toBe("open");
    expect(busiestOpenPeriod([])).toBeNull();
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
  it("shows a Jira-like board: a column per status, the whole card opens the form (Efe 23 Ara)", () => {
    const html = renderToStaticMarkup(
      <ParticipantTaskList
        serverNow="2026-12-22T09:00:00Z"
        items={[
          task("1"),
          task("2", { status: "draft", statusLabel: "Devam ediyor (3/8 soru)", progress: { answered: 3, total: 8 } }),
          task("3", { status: "submitted", statusLabel: "Tamamlandı", relation: "member_to_program_team", rateeName: "Program Ekibi 1" }),
          task("4", { status: "not_completed", statusLabel: "Süresi geçti" }),
        ]}
      />,
    );
    expect(html).toContain('aria-label="Başla: Elif Şahin, Bekliyor"');
    expect(html).toContain("Devam et: Elif Şahin, Devam ediyor (3/8 soru)");
    expect(html).toContain("Görüntüle: Program Ekibi 1, Tamamlandı");
    expect(html).toContain("lucide-crown");
    // Columns with their counts; "Süresi geçti" only because such a form exists. The column says the status: no badge.
    for (const title of ["BAŞLANMADI", "DEVAM EDİYOR", "TAMAMLANDI", "SÜRESİ GEÇTİ"]) expect(html).toContain(title);
    expect(html).toMatch(/data-task-column="draft"[\s\S]*?Devam et: Elif Şahin/);
    expect(html).toContain("3/8 soru");
    expect(html).not.toContain('data-slot="badge"');
    expect(html).toContain("var(--chart-peer)");
    // No buttons on the cards; the card's link says the action.
    expect(html.match(/data-slot="row-link"/g)).toHaveLength(3);
    expect(html).not.toMatch(/>(Başla|Devam et|Görüntüle)<\/a>/);
    // Filters on one row and the count; the board needs no Durum filter; no native select, no description line.
    expect(html).not.toContain("<select");
    expect(html).not.toContain(">Durum</span>");
    expect(html).toMatch(/data-task-summary=""[^>]*>4 form</);
    expect(html).not.toContain("Dolduracağın ve gönderdiğin formlar");
    // Süresi geçen forma bağlantı yoktur.
    expect(html).not.toContain('href="/degerlendirmeler/4"');
    expect(html).not.toContain("Geçmiş dönemler");
  });

  it("filters from the address and offers Filtreleri temizle", () => {
    address.query = "donem=open&tur=teammate";
    const html = renderToStaticMarkup(
      <ParticipantTaskList
        serverNow="2026-12-22T09:00:00Z"
        items={[task("1"), task("2", { status: "draft", statusLabel: "Devam ediyor" }), task("3", { relation: "self", rateeName: "Ben" })]}
      />,
    );
    address.query = "";
    expect(html).toMatch(/data-task-summary=""[^>]*>2 \/ 3 form</);
    expect(html).toContain("Filtreleri temizle");
    expect(html).toContain('data-active="true"');
    // Efe (23 Ara): Dönem is the first select of the same filter bar, not a header action.
    const bar = html.slice(html.indexOf('aria-label="Formları süz"'));
    expect(bar.indexOf(">Dönem<")).toBeGreaterThan(-1);
    expect(bar.indexOf(">Dönem<")).toBeLessThan(bar.indexOf(">Kişi<"));
    expect(html).toContain("Form yok");
  });

  it("drops the program name and the type label that would only repeat", () => {
    const items = [task("1", { periodTitle: "360° Değerlendirme · Sprint 3 ara" }), task("2")];
    const html = renderToStaticMarkup(<ParticipantTaskList serverNow="2026-12-22T09:00:00Z" items={items} />);
    expect(html).not.toContain(">Akran</span>");
    expect(html).not.toMatch(/data-filter-trigger[\s\S]*?360° Değerlendirme · [\s\S]*?<\/button>/);
    expect(html).not.toContain("overflow-y-auto");
  });

  it("explains an empty list", () => {
    expect(renderToStaticMarkup(<ParticipantTaskList serverNow="2026-12-22T09:00:00Z" items={[]} />)).toContain("Henüz formun yok");
  });
});
