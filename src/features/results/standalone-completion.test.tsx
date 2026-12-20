import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import {
  CompletionViewTabs,
  parseCompletionViewMode,
} from "./completion-view-tabs";
import {
  buildStandalonePeriodDetail,
  buildStandalonePeriodSummaries,
  formatStandaloneRemainingLabel,
  loadStandaloneCompletion,
  type LoadStandaloneCompletionDeps,
  type StandaloneAssignmentRow,
  type StandalonePeriodRaw,
} from "./standalone-completion";
import { StandaloneCompletionView } from "./standalone-completion-view";

const NOW = new Date("2026-12-20T09:00:00.000Z");
const PERIOD_OPEN = "11111111-1111-4111-8111-111111111111";
const PERIOD_CLOSED = "22222222-2222-4222-8222-222222222222";
const PERIOD_OVERDUE = "33333333-3333-4333-8333-333333333333";
const PERIOD_TODAY = "44444444-4444-4444-8444-444444444444";

const SAMPLE_PERIODS: StandalonePeriodRaw[] = [
  {
    id: PERIOD_CLOSED,
    title: "Geçmiş Akran Değerlendirmesi",
    status: "closed",
    source: "peer_import",
    startsAt: "2026-11-01T09:00:00.000Z",
    endsAt: "2026-11-10T15:00:00.000Z",
    assignmentRaterTypes: ["teammate"],
  },
  {
    id: "draft-1",
    title: "Taslak Değerlendirme",
    status: "draft",
    source: "peer_import",
    startsAt: "2026-12-25T09:00:00.000Z",
    endsAt: "2026-12-30T15:00:00.000Z",
    assignmentRaterTypes: ["self"],
  },
  {
    id: PERIOD_OPEN,
    title: "Genel Program Anketi",
    status: "active",
    source: "peer_import",
    startsAt: "2026-12-18T09:00:00.000Z",
    endsAt: "2026-12-23T15:00:00.000Z",
    assignmentRaterTypes: ["self", "teammate"],
  },
];

const SAMPLE_ASSIGNMENTS: StandaloneAssignmentRow[] = [
  {
    periodId: PERIOD_OPEN,
    raterId: "u-participant",
    raterTeamId: 1,
    status: "pending",
    raterType: "self",
    removedAt: null,
    lastRemindedAt: "2026-12-19T10:00:00.000Z",
  },
  {
    periodId: PERIOD_OPEN,
    raterId: "u-participant",
    raterTeamId: 1,
    status: "completed",
    raterType: "teammate",
    removedAt: null,
  },
  {
    periodId: PERIOD_OPEN,
    raterId: "u-mentor",
    raterTeamId: 1,
    status: "pending",
    raterType: "mentor",
    removedAt: null,
  },
  {
    periodId: PERIOD_OPEN,
    raterId: "u-done",
    raterTeamId: 2,
    status: "completed",
    raterType: "teammate",
    removedAt: null,
  },
  {
    periodId: PERIOD_OPEN,
    raterId: "u-removed",
    raterTeamId: 1,
    status: "pending",
    raterType: "self",
    removedAt: "2026-12-18T12:00:00.000Z",
  },
];

describe("parseCompletionViewMode", () => {
  it("selects bagimsiz only for the exact query value", () => {
    expect(parseCompletionViewMode("bagimsiz")).toBe("bagimsiz");
    expect(parseCompletionViewMode(["bagimsiz", "sprint"])).toBe("bagimsiz");
    expect(parseCompletionViewMode("sprint")).toBe("sprint");
    expect(parseCompletionViewMode(undefined)).toBe("sprint");
    expect(parseCompletionViewMode("other")).toBe("sprint");
  });
});

describe("buildStandalonePeriodSummaries", () => {
  it("excludes draft periods, sorts active first, excludes removed assignments, and builds audience labels", () => {
    const summaries = buildStandalonePeriodSummaries(
      SAMPLE_PERIODS,
      SAMPLE_ASSIGNMENTS,
      NOW,
    );

    expect(summaries.map((p) => p.id)).toEqual([PERIOD_OPEN, PERIOD_CLOSED]);

    const open = summaries[0];
    expect(open.completion).toEqual({
      assigned: 4,
      completed: 2,
      remaining: 2,
      percent: 50,
    });
    expect(open.raterCount).toBe(3);
    expect(open.audienceLabels).toEqual(["Öz", "Akran", "Mentor → Üye"]);
    expect(open.daysLeft).toBe(3);
    expect(open.isOverdue).toBe(false);
    expect(formatStandaloneRemainingLabel(open)).toBe("3 gün kaldı");

    const closed = summaries[1];
    expect(closed.completion).toEqual({
      assigned: 0,
      completed: 0,
      remaining: 0,
      percent: null,
    });
    expect(closed.audienceLabels).toEqual(["Akran"]);
    expect(formatStandaloneRemainingLabel(closed)).toBe("Tamamlandı");
  });

  it("formats overdue and due-today active periods", () => {
    const summaries = buildStandalonePeriodSummaries(
      [
        {
          id: PERIOD_OVERDUE,
          title: "Süresi Geçen",
          status: "active",
          source: "peer_import",
          startsAt: "2026-12-10T09:00:00.000Z",
          endsAt: "2026-12-19T15:00:00.000Z",
          assignmentRaterTypes: ["teammate"],
        },
        {
          id: PERIOD_TODAY,
          title: "Bugün Biten",
          status: "active",
          source: "peer_import",
          startsAt: "2026-12-10T09:00:00.000Z",
          endsAt: "2026-12-20T18:00:00.000Z",
          assignmentRaterTypes: ["teammate"],
        },
      ],
      [],
      NOW,
    );

    const overdue = summaries.find((p) => p.id === PERIOD_OVERDUE)!;
    const today = summaries.find((p) => p.id === PERIOD_TODAY)!;

    expect(formatStandaloneRemainingLabel(overdue)).toBe("Süresi geçti");
    expect(formatStandaloneRemainingLabel(today)).toBe("Bugün bitiyor");
  });
});

describe("buildStandalonePeriodDetail", () => {
  it("lists pending people first, marks done vs pending, keeps latest reminder timestamp, and sets canRemind only for participant tasks", () => {
    const [openPeriod] = buildStandalonePeriodSummaries(
      [SAMPLE_PERIODS[2]],
      SAMPLE_ASSIGNMENTS,
      NOW,
    );

    const detail = buildStandalonePeriodDetail(openPeriod, SAMPLE_ASSIGNMENTS, {
      userNamesById: new Map([
        ["u-participant", "Ada Katılımcı"],
        ["u-mentor", "Can Mentor"],
        ["u-done", "Bora Tamam"],
      ]),
      teamNamesById: new Map([
        [1, "Squad Alfa"],
        [2, "Squad Beta"],
      ]),
      lastRemindedByUserId: new Map([
        ["u-participant", "2026-12-20T08:00:00.000Z"],
      ]),
    });

    expect(detail.completedPeopleCount).toBe(1);
    expect(detail.pendingPeopleCount).toBe(2);
    expect(detail.people.map((p) => p.userId)).toEqual([
      "u-participant",
      "u-mentor",
      "u-done",
    ]);

    expect(detail.people[0]).toMatchObject({
      userName: "Ada Katılımcı",
      teamName: "Squad Alfa",
      completed: 1,
      total: 2,
      isDone: false,
      canRemind: true,
      lastRemindedAt: "2026-12-20T08:00:00.000Z",
    });
    expect(detail.people[1]).toMatchObject({
      userName: "Can Mentor",
      completed: 0,
      total: 1,
      isDone: false,
      canRemind: false,
    });
    expect(detail.people[2]).toMatchObject({
      userName: "Bora Tamam",
      completed: 1,
      total: 1,
      isDone: true,
      canRemind: false,
    });
  });
});

describe("loadStandaloneCompletion", () => {
  function makeDeps(
    overrides: Partial<LoadStandaloneCompletionDeps> = {},
  ): LoadStandaloneCompletionDeps {
    return {
      authorize: async () => ({ ok: true }),
      fetchStandalonePeriods: async () => SAMPLE_PERIODS,
      fetchAssignmentsForPeriods: async () => SAMPLE_ASSIGNMENTS,
      fetchDetailLookups: async () => ({
        userNamesById: new Map([
          ["u-participant", "Ada Katılımcı"],
          ["u-mentor", "Can Mentor"],
          ["u-done", "Bora Tamam"],
        ]),
        teamNamesById: new Map([[1, "Squad Alfa"]]),
        lastRemindedByUserId: new Map(),
      }),
      now: () => NOW,
      ...overrides,
    };
  }

  it("stops on authorization failure without querying periods", async () => {
    const fetchStandalonePeriods = vi.fn();
    const result = await loadStandaloneCompletion(
      undefined,
      makeDeps({
        authorize: async () => ({ ok: false, message: AUTH_MESSAGES.forbidden }),
        fetchStandalonePeriods,
      }),
    );

    expect(result).toEqual({ ok: false, message: AUTH_MESSAGES.forbidden });
    expect(fetchStandalonePeriods).not.toHaveBeenCalled();
  });

  it("skips assignment query when only draft or zero periods exist", async () => {
    const fetchAssignmentsForPeriods = vi.fn();
    const result = await loadStandaloneCompletion(
      undefined,
      makeDeps({
        fetchStandalonePeriods: async () => [SAMPLE_PERIODS[1]],
        fetchAssignmentsForPeriods,
      }),
    );

    expect(result).toEqual({
      ok: true,
      data: { periods: [], selectedDetail: null },
    });
    expect(fetchAssignmentsForPeriods).not.toHaveBeenCalled();
  });

  it("loads per-person detail when requestedPeriodId matches", async () => {
    const result = await loadStandaloneCompletion(PERIOD_OPEN, makeDeps());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedDetail?.period.id).toBe(PERIOD_OPEN);
      expect(result.data.selectedDetail?.people).toHaveLength(3);
    }
  });
});

describe("CompletionViewTabs", () => {
  it("marks the active tab with aria-current", () => {
    const html = renderToStaticMarkup(<CompletionViewTabs activeView="bagimsiz" />);

    expect(html).toContain("Sprint bazlı");
    expect(html).toContain("Sprintten bağımsız");
    expect(html).toContain('href="/ilerleme?gorunum=bagimsiz"');
    expect(html).toMatch(
      /<a[^>]*aria-current="page"[^>]*href="\/ilerleme\?gorunum=bagimsiz"[^>]*>Sprintten bağımsız<\/a>/,
    );
  });
});

describe("StandaloneCompletionView", () => {
  it("renders an honest empty state when no sprint-independent evaluations exist", () => {
    const html = renderToStaticMarkup(
      <StandaloneCompletionView
        data={{ periods: [], selectedDetail: null }}
        viewTabs={<CompletionViewTabs activeView="bagimsiz" />}
      />,
    );

    expect(html).toContain("Sprintten bağımsız değerlendirme bulunmuyor");
    expect(html).toContain("Sprint bazlı");
    expect(html).toContain("Sprintten bağımsız");
    expect(html).not.toContain("<table");
  });

  it("renders list rows with audience, completion rate, remaining time, and detail link", () => {
    const periods = buildStandalonePeriodSummaries(
      SAMPLE_PERIODS,
      SAMPLE_ASSIGNMENTS,
      NOW,
    );
    const html = renderToStaticMarkup(
      <StandaloneCompletionView
        data={{ periods, selectedDetail: null }}
        viewTabs={<CompletionViewTabs activeView="bagimsiz" />}
      />,
    );

    expect(html).toContain("Genel Program Anketi");
    expect(html).toContain("Öz, Akran, Mentor → Üye");
    expect(html).toContain("%50");
    expect(html).toContain("2/4");
    expect(html).toContain("3 gün kaldı");
    expect(html).toContain(
      `href="/ilerleme?gorunum=bagimsiz&amp;donem=${PERIOD_OPEN}"`,
    );
  });

  it("renders person-level status and reminder actions for active periods", () => {
    const periods = buildStandalonePeriodSummaries(
      [SAMPLE_PERIODS[2]],
      SAMPLE_ASSIGNMENTS,
      NOW,
    );
    const selectedDetail = buildStandalonePeriodDetail(
      periods[0],
      SAMPLE_ASSIGNMENTS,
      {
        userNamesById: new Map([
          ["u-participant", "Ada Katılımcı"],
          ["u-mentor", "Can Mentor"],
          ["u-done", "Bora Tamam"],
        ]),
        teamNamesById: new Map([[1, "Squad Alfa"]]),
        lastRemindedByUserId: new Map(),
      },
    );

    const html = renderToStaticMarkup(
      <StandaloneCompletionView
        data={{ periods, selectedDetail }}
        viewTabs={<CompletionViewTabs activeView="bagimsiz" />}
      />,
    );

    expect(html).toContain("Listeye dön");
    expect(html).toContain("Doldurdu");
    expect(html).toContain("Doldurmadı");
    expect(html).toContain("Hepsine hatırlat");
    expect(html).toContain(
      'aria-label="Ada Katılımcı için hatırlatma gönder"',
    );
    expect(html).not.toContain(
      'aria-label="Can Mentor için hatırlatma gönder"',
    );
    expect(html).not.toContain(
      'aria-label="Bora Tamam için hatırlatma gönder"',
    );
  });

  it("hides reminder actions on closed periods", () => {
    const periods = buildStandalonePeriodSummaries(
      [SAMPLE_PERIODS[0]],
      [
        {
          periodId: PERIOD_CLOSED,
          raterId: "u-participant",
          raterTeamId: 1,
          status: "pending",
          raterType: "self",
          removedAt: null,
        },
      ],
      NOW,
    );
    const selectedDetail = buildStandalonePeriodDetail(
      periods[0],
      [
        {
          periodId: PERIOD_CLOSED,
          raterId: "u-participant",
          raterTeamId: 1,
          status: "pending",
          raterType: "self",
          removedAt: null,
        },
      ],
      {
        userNamesById: new Map([["u-participant", "Ada Katılımcı"]]),
        teamNamesById: new Map(),
        lastRemindedByUserId: new Map(),
      },
    );

    const html = renderToStaticMarkup(
      <StandaloneCompletionView data={{ periods, selectedDetail }} />,
    );

    expect(html).not.toContain("Hepsine hatırlat");
    expect(html).not.toContain("için hatırlatma gönder");
  });
});
