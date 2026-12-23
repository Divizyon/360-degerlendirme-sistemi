import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { FormsSummary } from "@/features/participant-overview/overview";
import type { MentorMemberRow } from "@/features/mentor-team-results/member-rows";

import type { TeamSnapshot } from "./mentor-overview";
import {
  MentorOverviewView,
  type MentorOverviewProps,
} from "./mentor-overview-view";

vi.mock("next/navigation", () => ({
  usePathname: () => "/mentor-genel-bakis",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const forms: FormsSummary = {
  total: 4,
  done: 3,
  left: 1,
  expired: 0,
  otherLeft: 0,
  percent: 75,
  headline: "1 formun kaldı",
  periodTitle: "360° Değerlendirme · Sprint 3",
  daysLabel: "5 gün var",
  deadlineLabel: "28 Aralık",
  types: [{ relation: "mentor", label: "Mentor", done: 3, total: 4 }],
} as FormsSummary;

const member = (id: string, name: string, overall: number | null) =>
  ({ id, name, overall }) as unknown as MentorMemberRow;

const snapshot = (
  periodId: string,
  label: string,
  overall: number,
  members: MentorMemberRow[],
): TeamSnapshot => ({
  periodId,
  label,
  overall,
  self: overall + 0.2,
  teammate: overall - 0.1,
  mentor: overall,
  members,
});

const previous = snapshot("p1", "Sprint 1", 3, [
  member("a", "Üye A", 3),
  member("b", "Üye B", 3.4),
]);
const current = snapshot("p2", "Sprint 2", 3.5, [
  member("a", "Üye A", 3.6),
  member("b", "Üye B", 3.2),
]);

const props = (
  overrides: Partial<MentorOverviewProps> = {},
): MentorOverviewProps => ({
  forms: { ok: true, data: forms },
  next: {
    ok: true,
    data: {
      forms: [
        {
          id: "f1",
          name: "Üye C",
          relation: "mentor",
          status: "draft",
          statusLabel: "Devam ediyor",
          progress: { answered: 2, total: 6 },
        },
        {
          id: "f2",
          name: "Üye D",
          relation: "mentor",
          status: "assigned",
          statusLabel: "Başlanmadı",
          progress: null,
        },
      ],
      more: 1,
    },
  },
  team: {
    ok: true,
    data: {
      periods: [
        { id: "p2", label: "Sprint 2" },
        { id: "p1", label: "Sprint 1" },
      ],
      current,
      previous,
      trend: [previous, current],
    },
  },
  inventory: {
    ok: true,
    data: {
      label: "Bitiş envanteri",
      teamAverageGap: 0.4,
      comparedMemberCount: 2,
      memberCount: 2,
      bestSections: [],
    },
  },
  news: null,
  ...overrides,
});

describe("MentorOverviewView", () => {
  it("lists the next forms as row links with the progress of a started one and the deadline", () => {
    const html = renderToStaticMarkup(<MentorOverviewView {...props()} />);
    expect(html).toContain("Sıradaki formların");
    expect(html).toContain(
      'aria-label="Devam et: Üye C, Mentor → üye, Devam ediyor"',
    );
    expect(html).toContain("2/6 soru");
    expect(html).toContain("5 gün kaldı");
    expect(html).toContain("Bütün formlar (+1)");
  });

  it("says all forms are done when nothing is left", () => {
    const html = renderToStaticMarkup(
      <MentorOverviewView
        {...props({ next: { ok: true, data: { forms: [], more: 0 } } })}
      />,
    );
    expect(html).toContain("Bütün formların tamam");
  });

  it("shows the page title, the forms progress and the team's change with an arrow", () => {
    const html = renderToStaticMarkup(<MentorOverviewView {...props()} />);
    expect(html).toContain("Genel bakış");
    expect(html).toContain("%75");
    // Team average 3,0 → 3,5: an upward change.
    expect(html).toContain("lucide-arrow-up");
    expect(html).toContain("+0,5");
  });

  it("lists members without row links and keeps the outline way to the team results", () => {
    const html = renderToStaticMarkup(<MentorOverviewView {...props()} />);
    expect(html).toContain("Üye A");
    expect(html).toContain("Üye B");
    const table = html.slice(html.indexOf('aria-label="Üyelerin genel puanı"'));
    expect(table.slice(0, table.indexOf("</table>"))).not.toContain("<a ");
    expect(html).toContain('href="/ekip-sonuclarim?donem=p2"');
    expect(html).toContain("Ekip sonuçları");
  });

  it("shows a note instead of charts without a published team period", () => {
    const html = renderToStaticMarkup(
      <MentorOverviewView
        {...props({
          team: {
            ok: true,
            data: { periods: [], current: null, previous: null, trend: [] },
          },
        })}
      />,
    );
    expect(html).toContain("Yayımlanmış ekip sonucu yok.");
    expect(html).not.toContain("Ekip sonuçları</a>");
  });

  it("shows the reader's error message in its card", () => {
    const html = renderToStaticMarkup(
      <MentorOverviewView
        {...props({ forms: { ok: false, message: "Görevler okunamadı." } })}
      />,
    );
    expect(html).toContain("Görevler okunamadı.");
  });
});
