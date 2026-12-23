import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PersonHeader, personBackHref, PRIVACY_NOTE } from "./person-header";
import { SegmentTabs } from "./segment-tabs";

const LEVELS = [
  { label: "Gelişen", minScore: 1, maxScore: 2.49 },
  { label: "Yetkin", minScore: 2.5, maxScore: 5 },
];

describe("PersonHeader (kompakt üst kısım)", () => {
  it("goes back to the Kişiler tab of the sprint", () => {
    expect(personBackHref(122)).toBe("/sonuclar/ekipler?sprint=122&sekme=kisiler");
    // Sonuçlarda ekip seçiliyse geri dönüşte korunur (Efe, 22 Ara).
    expect(personBackHref(122, 20)).toBe("/sonuclar/ekipler?sprint=122&ekip=20&sekme=kisiler");
  });

  it("shows name, team, the sprint average with its level stars and the one-line note", () => {
    const html = renderToStaticMarkup(
      <PersonHeader name="Ada Yılmaz" subtitle="Sprint 1 · Çınar" sprintId={122} sprintAverage={2.605} levels={LEVELS} />,
    );
    expect(html).toContain("<h1");
    expect(html).toContain("Ada Yılmaz");
    expect(html).toContain("2,61");
    expect(html).toContain("Yetkin");
    expect(html).toContain("★★");
    expect(html).toContain(PRIVACY_NOTE);
    expect(html).toContain('href="/sonuclar/ekipler?sprint=122&amp;sekme=kisiler"');
  });

  it("says so when there is no score or no level list", () => {
    expect(
      renderToStaticMarkup(<PersonHeader name="A" subtitle="S" sprintId={1} sprintAverage={null} levels={LEVELS} />),
    ).toContain("Henüz puan yok");
    expect(renderToStaticMarkup(<PersonHeader name="A" subtitle="S" sprintId={1} sprintAverage={3} levels={null} />)).toContain(
      "Seviye okunamadı",
    );
  });
});

describe("SegmentTabs", () => {
  it("links every item and marks the current one", () => {
    const html = renderToStaticMarkup(
      <SegmentTabs
        ariaLabel="Bölümler"
        current="b"
        items={[
          { id: "a", label: "Bir", href: "?x=a" },
          { id: "b", label: "İki", href: "?x=b" },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Bölümler"');
    expect(html).toMatch(/<a(?=[^>]*href="\?x=b")(?=[^>]*aria-current="page")(?=[^>]*bg-\[var\(--accent-default\)\])(?=[^>]*text-\[var\(--text-on-accent\)\])/);
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });
});
