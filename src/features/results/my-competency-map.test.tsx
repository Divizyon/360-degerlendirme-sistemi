import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NO_PROGRAM_TEAM_MESSAGE } from "./competency-map";
import { MyCompetencyMap } from "./my-competency-map";
import type { PerspectiveRow } from "./perspective-shared";

function row(id: string, programTeam: number | null): PerspectiveRow {
  return {
    competencyId: id,
    name: `Yetkinlik ${id}`,
    scores: { self: 4, teammate: null, mentor: programTeam === null ? 4 : null, program_team: programTeam },
    statuses: {
      self: "scored",
      teammate: "no_evaluation",
      mentor: programTeam === null ? "scored" : "no_evaluation",
      program_team: programTeam === null ? "no_evaluation" : "scored",
    },
    selfGapLabel: null,
  };
}

const chips = (html: string) => html.match(/<button[^>]*data-slot="chip"[^>]*>[^<]*<\/button>/g) ?? [];

describe("MyCompetencyMap — Program ekibi tab (Efe rev28)", () => {
  it("shows a passive Program ekibi tab and the reason when there is no program team evaluation", () => {
    const html = renderToStaticMarkup(<MyCompetencyMap rows={["a", "b", "c"].map((id) => row(id, null))} />);
    const programTeam = chips(html).find((chip) => chip.includes("Program ekibi"));

    expect(programTeam).toBeDefined();
    expect(programTeam).toContain(`disabled=""`);
    expect(html).toContain(NO_PROGRAM_TEAM_MESSAGE);
    expect(html).not.toContain("Program yürütücüsü");
  });

  it("compares Siz with Program ekibi when only the program team evaluated", () => {
    const html = renderToStaticMarkup(<MyCompetencyMap rows={["a", "b", "c"].map((id) => row(id, 3.5))} />);
    const programTeam = chips(html).find((chip) => chip.includes("Program ekibi"));

    expect(programTeam).not.toContain(`disabled=""`);
    expect(programTeam).toContain('aria-pressed="true"');
    expect(html).not.toContain(NO_PROGRAM_TEAM_MESSAGE);
    // Table header: Yetkinlik · Siz · Program ekibi; the line uses the program team chart token.
    expect(html).toMatch(/Siz<\/span><\/th><th[^>]*><span[^>]*><svg[^>]*><line[^>]*stroke="var\(--chart-lead\)"/);
    expect(html).toContain("3,5");
  });
});
