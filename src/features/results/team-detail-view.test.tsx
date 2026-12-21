import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import type { OverallCompletionData } from "./completion";
import { findTeamDetail } from "./team-detail";
import { PersonDetail, TeamDetailView } from "./team-detail-view";
import { TeamOverviewView } from "./team-overview-view";

const RATE = { assigned: 3, completed: 1, remaining: 2, percent: 33 };

const DATA: OverallCompletionData = {
  periods: [],
  selectedPeriod: {
    id: "p1",
    title: "Sprint 3",
    status: "active",
    statusLabel: "Açık",
    startsAt: "2026-12-14T07:00:00Z",
    endsAt: "2026-12-21T15:00:00Z",
  },
  completion: RATE,
  teamCompletions: [{ teamId: 7, teamName: "Çınar", completion: RATE }],
  participantsByTeam: [
    {
      teamId: 7,
      teamName: "Çınar",
      completion: RATE,
      participants: [
        {
          userId: "u1",
          userName: "Zeynep Kaya",
          completed: 1,
          total: 3,
          lastRemindedAt: null,
          byRaterType: [
            { raterType: "self", label: "Öz", completed: 1, total: 1 },
            { raterType: "teammate", label: "Akran", completed: 0, total: 2 },
          ],
        },
      ],
    },
  ],
};

const detail = findTeamDetail(DATA, "7")!;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("TeamDetailView (Efe rev35)", () => {
  it("shows the back link with the period, the team and the period line", () => {
    const html = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="degerlendirmeler" daysLeft={2} />);
    expect(html).toContain('href="/genel-bakis?donem=p1"');
    expect(text(html)).toContain("Çınar");
    expect(text(html)).toContain("Sprint 3");
    expect(text(html)).toContain("Açık");
  });

  it("goes back to Değerlendirme takibi when opened from its team rows (Efe, 21 Ara)", () => {
    const html = renderToStaticMarkup(
      <TeamDetailView detail={detail} initialTab="degerlendirmeler" daysLeft={2} section="ilerleme" />,
    );
    expect(html).toContain('href="/ilerleme?donem=p1"');
    expect(text(html)).toContain("Değerlendirme takibi");
    expect(html).not.toContain("/genel-bakis");
    expect(text(html)).toContain("Çınar");
  });

  it("opens Değerlendirmeler with the team's relations and the sprint info card", () => {
    const shown = text(renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="degerlendirmeler" daysLeft={2} />));
    expect(shown).toContain("Bu dönemin değerlendirmeleri");
    expect(shown).toContain("Öz Katılımcı → kendisi");
    expect(shown).toContain("Akran Katılımcı → ekip arkadaşı");
    expect(shown).toContain("0/2");
    expect(shown).toContain("Sprint bilgisi");
    expect(shown).toContain("Katılımcı 1 kişi");
    expect(shown).toContain("Kalan süre 2 gün");
    expect(shown).not.toContain("Teknik liderlik");
  });

  it("marks the open tab and opens the tab from the address", () => {
    const html = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="sure" daysLeft={null} />);
    expect(html.match(/<button[^>]*aria-selected="true"[^>]*>[^<]*<\/button>/)?.[0]).toContain("Süre ve kurallar");
    // Three tabs; Tamamlanma (Efe rev44) and Formlar (Efe rev49) were removed.
    const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)].map((match) => match[1]);
    expect(tabs).toEqual(["Değerlendirmeler", "Atamalar", "Süre ve kurallar"]);
  });

  it("links Atamalar to the period page", () => {
    expect(renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="atamalar" daysLeft={null} />)).toContain(
      'href="/donemler/p1/atamalar"',
    );
  });

  it("shows Atamalar per person: assigned, completed, remaining, progress; no relation chips or split line (Efe rev39, rev43)", () => {
    const html = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="atamalar" daysLeft={null} />);
    const table = text(html.slice(html.indexOf("<table"), html.indexOf("</table>")));
    expect(table).toContain("Kişi Atanan Tamamlanan Kalan İlerleme");
    expect(table).toContain("Zeynep Kaya , detayı aç 3 1 2 %33");
    expect(table).not.toContain("Öz 1/1");
    expect(html).not.toContain("İlişki türüne göre görevler");
    // The name is a button that opens the person detail; closed at first.
    expect(html).toMatch(/<button type="button" aria-expanded="false" aria-controls="[^"]+-person-u1"/);
    expect(html).toContain('scope="row"');
    expect(html).toContain("<caption");
    expect(text(html)).toContain("Tümü Bitirenler Bekleyenler");
    // No name search or sort control (Efe rev46): fixed order, least progress first.
    expect(html).not.toContain("İsimle ara");
    expect(text(html)).not.toContain("Sıralama");
  });

  it("lists only participants in Atamalar, and the count matches (Efe rev40)", () => {
    const group = detail.group!;
    const mentor = {
      userId: "m1",
      userName: "Burak Mentor",
      completed: 1,
      total: 4,
      lastRemindedAt: null,
      byRaterType: [{ raterType: "mentor" as const, label: "Mentor → Üye", completed: 1, total: 4 }],
    };
    const withMentor = { ...detail, group: { ...group, participants: [...group.participants, mentor] } };
    const html = renderToStaticMarkup(<TeamDetailView detail={withMentor} initialTab="atamalar" daysLeft={null} />);
    const table = text(html.slice(html.indexOf("<table"), html.indexOf("</table>")));
    expect(table).not.toContain("Burak Mentor");
    expect(text(html)).toContain("1 katılımcı gösteriliyor");
  });

  it("shows the squad role badge and the role filter only when roles are known (Efe rev41)", () => {
    const withRole = renderToStaticMarkup(
      <TeamDetailView detail={detail} initialTab="atamalar" daysLeft={null} squadRoles={{ u1: "tech_lead" }} />,
    );
    const table = text(withRole.slice(withRole.indexOf("<table"), withRole.indexOf("</table>")));
    expect(table).toContain("Zeynep Kaya , detayı aç Tech Lead");
    expect(text(withRole)).toContain("Rol Tüm roller Tech Lead");

    const without = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="atamalar" daysLeft={null} />);
    expect(text(without)).not.toContain("Tüm roller");
    expect(text(without)).not.toContain("Tech Lead");
  });

  it("person detail: per relation assigned/completed/remaining, a meter and whom they evaluate with status only (Efe rev43)", () => {
    const html = renderToStaticMarkup(
      <PersonDetail
        name="Zeynep Kaya"
        relations={[
          { raterType: "self", label: "Öz", assigned: 1, completed: 1, remaining: 0, percent: 100, ratees: [] },
          {
            raterType: "teammate",
            label: "Akran",
            assigned: 2,
            completed: 0,
            remaining: 2,
            percent: 0,
            ratees: [
              { rateeId: "u2", rateeName: "Ali Demir", squadRole: "qa", status: "pending" },
              { rateeId: "u3", rateeName: "İlkay Şen", squadRole: null, status: "draft" },
            ],
          },
        ]}
      />,
    );
    expect(text(html)).toContain("Öz Atanan 1 · Tamamlanan 1 · Kalan 0");
    expect(text(html)).toContain("Akran Atanan 2 · Tamamlanan 0 · Kalan 2");
    expect(text(html)).toContain("Ali Demir QA Bekliyor");
    expect(text(html)).toContain("İlkay Şen Devam ediyor");
    expect(html).toContain('aria-label="Akran: değerlendirilen kişiler"');
    expect(html).toContain('aria-label="Zeynep Kaya, Akran ilerleme"');
    expect(renderToStaticMarkup(<PersonDetail name="Ali" relations={[]} />)).toContain("bu dönem atanmış görev yok");
  });

  it("shows an empty state in Atamalar when nobody in the team has a task", () => {
    const shown = text(
      renderToStaticMarkup(<TeamDetailView detail={{ ...detail, group: null }} initialTab="atamalar" daysLeft={null} />),
    );
    expect(shown).toContain("Atanmış görev yok");
  });

  it("lists the dates and the anonymity rules under Süre ve kurallar", () => {
    const shown = text(renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="sure" daysLeft={null} />));
    expect(shown).toContain("Başlangıç");
    expect(shown).toContain("Süre 8 gün");
    expect(shown).toContain("Kalan süre Dönem açık değil");
    expect(shown).toContain("Akran Anonim");
    expect(shown).toContain("Öz Anonim değil");
  });
});

describe("TeamOverviewView cards (Efe rev35)", () => {
  it("makes each team card a link to its detail page with the period", () => {
    const html = renderToStaticMarkup(<TeamOverviewView data={DATA} />);
    expect(html).toContain('href="/genel-bakis/7?donem=p1"');
  });
  it("shows the program-wide completion as a summary card with four KPIs (Efe rev36)", () => {
    const shown = text(renderToStaticMarkup(<TeamOverviewView data={DATA} />));
    expect(shown).toContain("%33 1/3 görev Program geneli Sprint 3 Açık");
    // Efe (21 Ara): the counts say they are tasks.
    expect(shown).toContain("Atanan görev 3");
    expect(shown).toContain("Tamamlanan görev 1");
    expect(shown).toContain("Kalan görev 2");
    expect(shown).toContain("Tamamlayan ekip 0/1");
    expect(shown).not.toContain("Program geneli:");
    expect(shown).not.toContain(" soru");
  });

  it("shows the question set size of the evaluations next to the period (Efe, 21 Ara)", () => {
    const one = text(renderToStaticMarkup(<TeamOverviewView data={DATA} questionSetLabel="13 soru" />));
    expect(one).toContain("Program geneli Sprint 3 · 13 soru Açık");
    const range = text(renderToStaticMarkup(<TeamOverviewView data={DATA} questionSetLabel="13–15 soru" />));
    expect(range).toContain("Sprint 3 · 13–15 soru");
  });

  it("shows a dash and the no-assignment message when nothing is assigned", () => {
    const empty = { assigned: 0, completed: 0, remaining: 0, percent: null };
    const shown = text(renderToStaticMarkup(<TeamOverviewView data={{ ...DATA, completion: empty }} />));
    expect(shown).toContain("— 0/0 görev Program geneli");
    expect(shown).toContain(SYSTEM_MESSAGES.noAssignments);
  });
});
