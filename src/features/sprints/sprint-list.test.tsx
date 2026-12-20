import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SprintsPageData } from "./load-sprints";
import { SprintList } from "./sprint-list";

const ITERATION = { id: 2, name: "Güz 2026", startsOn: "2026-09-01", endsOn: "2027-01-31" };

const DATA: SprintsPageData = {
  iterations: [ITERATION, { id: 1, name: "Bahar 2026", startsOn: "2026-02-01", endsOn: "2026-06-30" }],
  selectedIteration: ITERATION,
  canCreate: true,
  sprints: [
    {
      id: 11,
      name: "Birinci",
      displayName: "Sprint 1 · Birinci",
      startsOn: "2026-09-01",
      endsOn: "2026-09-14",
      status: "finished",
      evaluationCount: 3,
      participantCount: 12,
    },
    {
      id: 12,
      name: "İkinci",
      displayName: "Sprint 2 · İkinci",
      startsOn: "2026-12-14",
      endsOn: "2026-12-27",
      status: "running",
      evaluationCount: 0,
      participantCount: 0,
    },
  ],
};

describe("SprintList", () => {
  it("lists the sprints with dates, status and evaluation count", () => {
    const html = renderToStaticMarkup(<SprintList {...DATA} />);
    expect(html).toContain("<h1>Sprintler</h1>");
    expect(html).toContain("Sprint 1 · Birinci");
    expect(html).toContain("1 – 14 Eylül 2026");
    expect(html).toContain("Bitti");
    expect(html).toContain("Sprint 2 · İkinci");
    expect(html).toContain("Sürüyor");
    expect(html).toContain('<span class="font-semibold">3</span> değerlendirme');
    expect(html).toContain("Program dönemi");
    expect(html).toContain('href="/sprintler?donem=1"');
  });

  it("shows the create button for the chosen program period only to those who may create", () => {
    expect(renderToStaticMarkup(<SprintList {...DATA} />)).toContain('href="/sprintler/yeni?donem=2"');
    const html = renderToStaticMarkup(<SprintList {...DATA} canCreate={false} />);
    expect(html).not.toContain("Sprint oluştur");
    expect(html).not.toContain("/sprintler/yeni");
  });

  it("050 EK 1: links each sprint to its participants (with the count) and, for editors, to its edit page", () => {
    const html = renderToStaticMarkup(<SprintList {...DATA} canEdit />);
    expect(html).toContain('href="/sprintler/11/katilimcilar"');
    expect(html).toContain("Katılımcılar (12)");
    expect(html).toContain('href="/sprintler/11/duzenle"');
    expect(html).toContain("Düzenle");

    const readOnly = renderToStaticMarkup(<SprintList {...DATA} />);
    expect(readOnly).toContain('href="/sprintler/12/katilimcilar"');
    expect(readOnly).not.toContain("/duzenle");
  });

  it("shows an empty state when the program period has no sprints", () => {
    const html = renderToStaticMarkup(<SprintList {...DATA} sprints={[]} />);
    expect(html).toContain("Bu dönemde henüz sprint yok.");
    expect(html).toContain('data-slot="empty-state"');
  });

  it("explains what to do when there is no program period", () => {
    const html = renderToStaticMarkup(
      <SprintList iterations={[]} selectedIteration={null} sprints={[]} canCreate />,
    );
    expect(html).toContain("Henüz program dönemi yok.");
    expect(html).not.toContain("Sprint oluştur");
  });
});
