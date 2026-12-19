import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildMemberRow } from "./member-rows";
import { MemberDetail, MemberTable, memberRadarSeries } from "./member-table";

const names = new Map([["c1", "İletişim"]]);
const visible = buildMemberRow(
  { id: "u1", name: "Ada Yıldız" },
  [
    { evaluation_type: null, score: 3.6, hidden: false },
    { evaluation_type: "self", score: 3.5, hidden: false },
    { evaluation_type: "teammate", score: 3.7, hidden: false },
    { evaluation_type: "mentor", score: 3.5, hidden: false },
  ],
  [
    { competency_id: "c1", rater_type: "self", avg_score: 3.5, rater_count: 1, hidden_by_threshold: false },
    { competency_id: "c1", rater_type: "teammate", avg_score: 3.7, rater_count: 3, hidden_by_threshold: false },
    { competency_id: "c1", rater_type: "mentor", avg_score: 3.5, rater_count: 1, hidden_by_threshold: false },
  ],
  names,
);
const hidden = buildMemberRow(
  { id: "u2", name: "Can Er" },
  [
    { evaluation_type: null, score: null, hidden: true },
    { evaluation_type: "self", score: 4.1, hidden: false },
    { evaluation_type: "teammate", score: null, hidden: true },
  ],
  [{ competency_id: "c1", rater_type: "teammate", avg_score: null, rater_count: 2, hidden_by_threshold: true }],
  names,
);

describe("MemberTable", () => {
  it("shows a row per member with peer count, a locked hidden peer and the self-gap", () => {
    const html = renderToStaticMarkup(<MemberTable members={[visible, hidden]} periodLabel="Sprint 2 · Alfa" />);
    expect(html).toContain("Ada Yıldız");
    expect(html).toContain("3,7");
    expect(html).toContain("· 3 kişi");
    expect(html).toContain("Uyumlu");
    expect(html).toContain("Gizli");
    expect(html).toContain('aria-label="Can Er ayrıntısı"');
  });
});

describe("MemberDetail", () => {
  it("draws Öz / Akran / Mentor and values per competency", () => {
    const html = renderToStaticMarkup(<MemberDetail row={visible} periodLabel="Sprint 2 · Alfa" />);
    expect(memberRadarSeries(visible).map((s) => s.name)).toEqual(["Öz", "Akran", "Mentor"]);
    expect(html).toContain("Sprint 2 · Alfa");
    expect(html).toContain("İletişim");
  });

  it("shows the weight breakdown when the period weights are known (REV23)", () => {
    const withWeights = buildMemberRow(
      { id: "u3", name: "Ece Kar" },
      [
        { evaluation_type: "self", score: 3.5, hidden: false },
        { evaluation_type: "mentor", score: 3.5, hidden: false },
      ],
      [],
      names,
      [
        { typeId: "self", weight: 40 },
        { typeId: "mentor", weight: 60 },
      ],
    );
    const html = renderToStaticMarkup(<MemberDetail row={withWeights} periodLabel="Sprint 2 · Alfa" />);
    expect(html).toContain('data-slot="weight-breakdown"');
    expect(html).toContain("%60");
    expect(html).toContain('id="member-weight-u3"');
    expect(renderToStaticMarkup(<MemberDetail row={visible} periodLabel="Sprint 2 · Alfa" />)).not.toContain(
      'data-slot="weight-breakdown"',
    );
  });

  it("leaves peer out of the radar and shows the threshold note when hidden", () => {
    const html = renderToStaticMarkup(<MemberDetail row={hidden} periodLabel="Sprint 2 · Alfa" />);
    expect(memberRadarSeries(hidden).map((s) => s.name)).toEqual(["Öz", "Mentor"]);
    expect(html).toContain("eşik altında");
    expect(html).toContain("Akran <b>—</b>");
  });
});
