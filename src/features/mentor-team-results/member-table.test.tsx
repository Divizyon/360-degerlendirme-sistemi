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
    { competency_id: "c1", rater_type: "self", avg_score: 3.5, rater_count: 1 },
    { competency_id: "c1", rater_type: "teammate", avg_score: 3.7, rater_count: 3 },
    { competency_id: "c1", rater_type: "mentor", avg_score: 3.5, rater_count: 1 },
  ],
  names,
);
/** Tek akranlı üye: değerlendirici sayısı şartı yok (PO, 22 Aralık 2026). */
const onePeer = buildMemberRow(
  { id: "u2", name: "Can Er" },
  [
    { evaluation_type: null, score: 3.9, hidden: false },
    { evaluation_type: "self", score: 4.1, hidden: false },
    { evaluation_type: "teammate", score: 2.4, hidden: false },
  ],
  [{ competency_id: "c1", rater_type: "teammate", avg_score: 2.4, rater_count: 1 }],
  names,
);
/** Veritabanı akran puanını boş döndürdü: hücre "—". */
const noPeer = buildMemberRow(
  { id: "u3", name: "Efe Ak" },
  [
    { evaluation_type: null, score: null, hidden: true },
    { evaluation_type: "self", score: 4.1, hidden: false },
    { evaluation_type: "teammate", score: null, hidden: true },
  ],
  [{ competency_id: "c1", rater_type: "teammate", avg_score: null, rater_count: 0 }],
  names,
);

describe("MemberTable", () => {
  it("shows a row per member with peer count and the self-gap; a single peer is shown, never locked", () => {
    const html = renderToStaticMarkup(
      <MemberTable members={[visible, onePeer, noPeer]} periodLabel="Sprint 2 · Alfa" />,
    );
    expect(html).toContain("Ada Yıldız");
    expect(html).toContain("3,7");
    expect(html).toContain("· 3 kişi");
    expect(html).toContain("Uyumlu");
    expect(html).toContain("2,4");
    expect(html).toContain("· 1 kişi");
    expect(html).not.toContain("Gizli");
    expect(html).not.toContain("Eşik altı");
    expect(html).toContain('aria-label="Can Er ayrıntısı"');
    expect(html).toContain('aria-label="Efe Ak ayrıntısı"');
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

  it("keeps peer in the radar with a single peer and shows no threshold note", () => {
    const html = renderToStaticMarkup(<MemberDetail row={onePeer} periodLabel="Sprint 2 · Alfa" />);
    expect(memberRadarSeries(onePeer).map((s) => s.name)).toEqual(["Öz", "Akran", "Mentor"]);
    expect(html).not.toContain("eşik altında");
    expect(html).toContain("Akran <b>2,4</b>");
  });

  it("shows '—' for a missing peer score, not 0, with no threshold note", () => {
    const html = renderToStaticMarkup(<MemberDetail row={noPeer} periodLabel="Sprint 2 · Alfa" />);
    expect(memberRadarSeries(noPeer).map((s) => s.name)).toEqual(["Öz", "Akran", "Mentor"]);
    expect(html).not.toContain("eşik altında");
    expect(html).toContain("Akran <b>—</b>");
  });
});
