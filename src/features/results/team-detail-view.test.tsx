import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const address = { query: "" };
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address.query),
  usePathname: () => "/ilerleme/ekip/7",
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
  it("shows the back link to Değerlendirme takibi with the period, the team and the period line", () => {
    const html = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="degerlendirmeler" daysLeft={2} />);
    expect(html).toContain('href="/ilerleme?donem=p1"');
    expect(text(html)).toContain("Değerlendirme takibi");
    expect(html).not.toContain("/genel-bakis");
    expect(text(html)).toContain("Çınar");
    expect(text(html)).toContain("Sprint 3");
    expect(text(html)).toContain("Açık");
    // Efe (23 Ara): the meta line is the period and its status only; the dates are in Süre ve kurallar.
    const meta = html.match(/data-team-detail-meta=""[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "";
    expect(text(meta)).not.toMatch(/\d{2}\.\d{2}\.\d{4}/);
  });

  it("opens Değerlendirmeler with the team's relations and the sprint info card", () => {
    const shown = text(renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="degerlendirmeler" daysLeft={2} />));
    // Efe (23 Ara): no card title or description repeating the tab.
    expect(shown).not.toContain("Bu dönemin değerlendirmeleri");
    expect(shown).not.toContain("tamamlanan / atanan");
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
    // Efe (23 Ara): browser tabs (links with ?sekme=); the chosen one has aria-current.
    expect(html.match(/<a[^>]*aria-current="page"[^>]*>[^<]*/)?.[0]).toContain("Süre ve kurallar");
    // Three tabs; Tamamlanma (Efe rev44) and Formlar (Efe rev49) were removed.
    const tabs = [...html.matchAll(/<a[^>]*data-browser-tab="[^"]*"[^>]*>([^<]*)/g)].map((match) => match[1]);
    expect(tabs).toEqual(["Değerlendirmeler", "Atamalar", "Süre ve kurallar"]);
    expect(html).toContain('href="/ilerleme/ekip/7?donem=p1&amp;sekme=sure"');
  });

  it("Atamalar filters: Rol and Durum menus, count and Filtreleri temizle from the address (Efe 23 Ara)", () => {
    const trig = (html: string) => [...html.matchAll(/data-filter-trigger=""[^>]*>[\s\S]*?<span class="truncate[^"]*">([^<]*)</g)].map((m) => m[1]);
    const plain = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="atamalar" daysLeft={null} />);
    expect(trig(plain)).toEqual(["Tümü"]);
    expect(plain).not.toContain("<select");
    expect(plain).not.toContain("Filtreleri temizle");
    expect(plain).toMatch(/data-assignments-summary=""[^>]*>\d+ katılımcı gösteriliyor</);
    address.query = "sekme=atamalar&durum=bekleyenler";
    const pending = renderToStaticMarkup(<TeamDetailView detail={detail} initialTab="atamalar" daysLeft={null} />);
    address.query = "";
    expect(trig(pending)).toEqual(["Bekleyenler"]);
    expect(pending).toContain('data-active="true"');
    expect(pending).toMatch(/data-assignments-summary=""[^>]*>\d+ \/ \d+ katılımcı gösteriliyor</);
    expect(pending).toContain("Filtreleri temizle");
    // The clear address keeps the tab, drops the filters.
    expect(pending).toMatch(/href="\?sekme=atamalar"[^>]*>Filtreleri temizle/);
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
    // Efe (23 Ara): the role filter is a menu (FilterSelect) with "Tüm roller" and the known roles.
    expect(text(withRole)).toContain("Rol Tüm roller");
    expect(withRole).toMatch(/href="\?rol=tech_lead"[^>]*>Tech Lead</);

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

  it("shows the countdown, the dates and the anonymity rules under Süre ve kurallar", () => {
    const show = (today: string | null, status: "active" | "closed" = "active") =>
      text(
        renderToStaticMarkup(
          <TeamDetailView
            detail={{ ...detail, period: { ...detail.period, status } }}
            initialTab="sure"
            daysLeft={null}
            today={today}
          />,
        ),
      );
    const open = show("2026-12-16");
    expect(open).toContain("5 gün kaldı");
    expect(open).toContain("Bugün");
    expect(open).toContain("Başlangıç 14 Ara 2026, 10:00");
    expect(open).toContain("Bitiş 21 Ara 2026, 18:00");
    expect(open).toMatch(/Sürenin % ?38 kadarı geçti/);
    expect(open).toContain("Toplam 8 gün Geçen 3 gün Kalan 5 gün");
    expect(open).toContain("Akran Anonim");
    expect(open).toContain("Öz Anonim değil");
    expect(show("2026-12-21")).toContain("Bugün bitiyor");
    expect(show("2026-12-11")).toContain("3 gün sonra başlıyor");
    expect(show("2026-12-22")).toContain("Süresi doldu");
    expect(show("2026-12-22", "closed")).toContain("Kapandı · 21 Ara 2026");
    // Without the server's day only the dates are shown.
    expect(show(null)).toContain("Başlangıç 14 Ara 2026, 10:00");
    expect(show(null)).not.toContain("kaldı");
  });
});

describe("TeamOverviewView cards (Efe rev35)", () => {
  it("makes each team card a link to the one team detail page (/ilerleme/ekip) with the period", () => {
    const html = renderToStaticMarkup(<TeamOverviewView data={DATA} />);
    expect(html).toContain('href="/ilerleme/ekip/7?donem=p1"');
  });
  // Efe (22 Ara, UI/UX revizesi): KPI cards, two charts, the teams table and the calendar.
  it("shows the KPI cards: completed with rate and total, remaining, days to close, the team behind", () => {
    const shown = text(renderToStaticMarkup(<TeamOverviewView data={DATA} />));
    expect(shown).toContain("Tamamlanan görev %33 1 Toplam 3 görev");
    expect(shown).toContain("Kalan görev 2 Görevlerin %67 kadarı");
    expect(shown).toContain("Kapanışa kalan Açık değil");
    expect(shown).toContain("Çınar geride %33 tamamlandı, 2 görev kalan.");
    // The program-wide numbers and "Tamamlayan ekip" stay (chart card).
    expect(shown).toContain("%33 program geneli · 1/3 görev");
    expect(shown).toContain("Tamamlayan ekip 0/1");
    expect(shown).not.toContain(" soru");
  });

  it("draws the trend and the closing days from activity only", () => {
    const activity = {
      daysLeft: 3,
      lastSevenDays: Array.from({ length: 7 }, (_, index) => ({ date: `2026-12-${15 + index}`, count: index === 6 ? 1 : 0 })),
    };
    const shown = text(renderToStaticMarkup(<TeamOverviewView data={{ ...DATA, activity }} />));
    expect(shown).toContain("Kapanışa kalan 3 gün");
    expect(shown).toContain("Geçen gün 8/8");
    expect(shown).toContain("Tamamlanan görevler 1 bugün +1 Toplam, son 7 günün sonunda");
    expect(text(renderToStaticMarkup(<TeamOverviewView data={DATA} />))).toContain("Günlük tamamlama verisi yok.");
  });

  it("fills the passed days and the remaining bar from 0 on first load (Efe 23 Ara); the final values stay in the DOM", () => {
    const activity = {
      daysLeft: 3,
      lastSevenDays: Array.from({ length: 7 }, (_, index) => ({ date: `2026-12-${15 + index}`, count: index === 6 ? 1 : 0 })),
    };
    const html = renderToStaticMarkup(<TeamOverviewView data={{ ...DATA, activity }} />);
    // Today is the last day, so all 8 days count as passed; they animate one after the other.
    expect(html.match(/overview-day-rise/g)).toHaveLength(8);
    expect(html).toContain("animation-delay:calc(var(--chart-enter-duration) * 0.28)");
    expect(html).not.toContain("animation-delay:calc(var(--chart-enter-duration) * 0.32)");
    expect(html).toContain("overview-meter-rise");
    expect(text(html)).toContain("Geçen gün 8/8");
  });

  it("lists the teams with the team and page-wide reminders while the period is open", () => {
    const html = renderToStaticMarkup(<TeamOverviewView data={DATA} />);
    expect(text(html)).toContain("Çınar 1 katılımcı");
    expect(html).toContain("Hepsine hatırlat");
    expect(html).toContain('aria-label="Hatırlat: Çınar ekibinde bekleyen görevi olanlara"');
    expect(html).toContain('aria-label="Ekibe hatırlat: Çınar ekibinde bekleyen görevi olanlara"');
    const closed = renderToStaticMarkup(
      <TeamOverviewView data={{ ...DATA, selectedPeriod: { ...DATA.selectedPeriod!, status: "closed", statusLabel: "Geçmiş" } }} />,
    );
    expect(closed).not.toContain("hatırlat");
  });

  it("makes the whole team row and phone block one stretched link; the reminder sits above it (Efe, 23 Ara)", () => {
    const html = renderToStaticMarkup(<TeamOverviewView data={DATA} />);
    // One real link per layout (table + phone list), each stretched over its row/block.
    const links = html.match(/<a [^>]*href="\/ilerleme\/ekip\/7\?donem=p1"[^>]*>/g) ?? [];
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toContain("after:absolute after:inset-0");
    expect(html).toMatch(/<tr[^>]*class="[^"]*relative cursor-pointer/);
    expect(html).toMatch(/<li[^>]*class="[^"]*relative cursor-pointer/);
    // The reminder buttons are raised above the link and never inside it (no nested <a>/<button>).
    const actions = html.match(/data-slot="row-action" class="relative z-10[^"]*"/g) ?? [];
    expect(actions).toHaveLength(2);
    for (const anchor of html.match(/<a [\s\S]*?<\/a>/g) ?? []) expect(anchor).not.toContain("<button");
  });

  it("has only the title and the selects at the top: no description, period line or status badge (Efe, 23 Ara)", () => {
    const shown = text(renderToStaticMarkup(<TeamOverviewView data={DATA} />));
    // Title, the select label(s), then straight the cards.
    expect(shown).toMatch(/^ Genel bakış Dönem Dönem seç Tamamlanan görev/);
    expect(shown).not.toContain("ne kadar tamamladığı");
    expect(shown).not.toMatch(/Açık(?! değil)/);
  });

  it("shows the no-assignment message and no charts when nothing is assigned", () => {
    const empty = { assigned: 0, completed: 0, remaining: 0, percent: null };
    const shown = text(renderToStaticMarkup(<TeamOverviewView data={{ ...DATA, completion: empty }} />));
    expect(shown).toContain("Atanan görev yok");
    expect(shown).toContain(SYSTEM_MESSAGES.noAssignments);
    expect(shown).not.toContain("Ekiplerin görevleri");
  });
});
