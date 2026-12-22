import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/ilerleme",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import type { RawIterationRow } from "./iteration-completion";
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
const PERIOD_OTHER_ITERATION = "55555555-5555-4555-8555-555555555555";
const PERIOD_OVERDUE = "33333333-3333-4333-8333-333333333333";
const PERIOD_TODAY = "44444444-4444-4444-8444-444444444444";

const FALL: RawIterationRow = {
  id: 8,
  name: "Güz 2026 Dönemi",
  startsOn: "2026-09-01",
  endsOn: "2027-01-31",
};
const SPRING: RawIterationRow = {
  id: 9,
  name: "Bahar 2027 Dönemi",
  startsOn: "2027-02-15",
  endsOn: "2027-06-30",
};

const SAMPLE_PERIODS: StandalonePeriodRaw[] = [
  {
    id: PERIOD_CLOSED,
    iterationId: 8,
    title: "Geçmiş Akran Değerlendirmesi",
    status: "closed",
    source: "peer_import",
    startsAt: "2026-11-01T09:00:00.000Z",
    endsAt: "2026-11-10T15:00:00.000Z",
    assignmentRaterTypes: ["teammate"],
  },
  {
    id: "draft-1",
    iterationId: 8,
    title: "Taslak Değerlendirme",
    status: "draft",
    source: "peer_import",
    startsAt: "2026-12-25T09:00:00.000Z",
    endsAt: "2026-12-30T15:00:00.000Z",
    assignmentRaterTypes: ["self"],
  },
  {
    id: PERIOD_OPEN,
    iterationId: 8,
    title: "Genel Program Anketi",
    status: "active",
    source: "peer_import",
    startsAt: "2026-12-18T09:00:00.000Z",
    endsAt: "2026-12-23T15:00:00.000Z",
    assignmentRaterTypes: ["self", "teammate"],
  },
  {
    id: PERIOD_OTHER_ITERATION,
    iterationId: 9,
    title: "Bahar Başlangıç Envanteri",
    status: "active",
    source: "system",
    startsAt: "2027-02-20T09:00:00.000Z",
    endsAt: "2027-02-28T15:00:00.000Z",
    assignmentRaterTypes: ["self"],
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

const BASE_PERIODS = SAMPLE_PERIODS.slice(0, 3);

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
      BASE_PERIODS,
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
      [BASE_PERIODS[2]],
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
      fetchIterations: async () => [FALL, SPRING],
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
        fetchIterations: undefined,
        fetchStandalonePeriods: async () => [SAMPLE_PERIODS[1]],
        fetchAssignmentsForPeriods,
      }),
    );

    expect(result).toEqual({
      ok: true,
      data: {
        iterations: [],
        selectedIteration: null,
        periods: [],
        selectedDetail: null,
      },
    });
    expect(fetchAssignmentsForPeriods).not.toHaveBeenCalled();
  });

  it("scopes standalone periods to the selected program period and loads assignments once", async () => {
    const fetchAssignmentsForPeriods = vi.fn(async () => SAMPLE_ASSIGNMENTS);
    const result = await loadStandaloneCompletion(
      "8",
      makeDeps({ fetchAssignmentsForPeriods }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.iterations.map((item) => item.id)).toEqual(["9", "8"]);
    expect(result.data.selectedIteration?.id).toBe("8");
    expect(result.data.periods.map((item) => item.id)).toEqual([
      PERIOD_OPEN,
      PERIOD_CLOSED,
    ]);
    expect(fetchAssignmentsForPeriods).toHaveBeenCalledTimes(1);
    expect(fetchAssignmentsForPeriods).toHaveBeenCalledWith([
      PERIOD_CLOSED,
      PERIOD_OPEN,
    ]);
  });

  it("switches to the requested program period via ?donem=<iterationId>", async () => {
    const result = await loadStandaloneCompletion("9", makeDeps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.selectedIteration?.id).toBe("9");
    expect(result.data.periods.map((item) => item.id)).toEqual([
      PERIOD_OTHER_ITERATION,
    ]);
  });

  it("loads per-person detail when requestedDetailPeriodId matches", async () => {
    const result = await loadStandaloneCompletion(
      "8",
      makeDeps(),
      PERIOD_OPEN,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedIteration?.id).toBe("8");
      expect(result.data.selectedDetail?.period.id).toBe(PERIOD_OPEN);
      expect(result.data.selectedDetail?.people).toHaveLength(3);
    }
  });

  it("supports legacy ?donem=<periodUuid> URLs by deriving iteration and detail", async () => {
    const result = await loadStandaloneCompletion(PERIOD_OPEN, makeDeps());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.selectedIteration?.id).toBe("8");
      expect(result.data.selectedDetail?.period.id).toBe(PERIOD_OPEN);
      expect(result.data.selectedDetail?.people).toHaveLength(3);
    }
  });
});

describe("CompletionViewTabs", () => {
  it("marks the active tab with aria-current and preserves ?donem=", () => {
    const html = renderToStaticMarkup(
      <CompletionViewTabs activeView="bagimsiz" selectedIterationId="8" />,
    );

    expect(html).toContain("Sprint bazlı");
    expect(html).toContain("Sprintten bağımsız");
    expect(html).toContain('href="/ilerleme?donem=8"');
    expect(html).toContain('href="/ilerleme?gorunum=bagimsiz&amp;donem=8"');
    expect(html).toMatch(
      /<a[^>]*aria-current="page"[^>]*href="\/ilerleme\?gorunum=bagimsiz&amp;donem=8"[^>]*>Sprintten bağımsız<\/a>/,
    );
  });

  it("omits ?donem= when no iteration is selected", () => {
    const html = renderToStaticMarkup(<CompletionViewTabs activeView="sprint" />);

    expect(html).toContain('href="/ilerleme"');
    expect(html).toContain('href="/ilerleme?gorunum=bagimsiz"');
  });
});

describe("StandaloneCompletionView", () => {
  it("renders an honest empty state when no sprint-independent evaluations exist", () => {
    const html = renderToStaticMarkup(
      <StandaloneCompletionView
        data={{
          iterations: [],
          selectedIteration: null,
          periods: [],
          selectedDetail: null,
        }}
        viewTabs={<CompletionViewTabs activeView="bagimsiz" />}
      />,
    );

    expect(html).toContain("Sprintten bağımsız değerlendirme bulunmuyor");
    expect(html).toContain("Sprint bazlı");
    expect(html).toContain("Sprintten bağımsız");
    expect(html).not.toContain("<table");
  });

  it("renders program period picker, list rows, completion rate, remaining time, and detail link with &degerlendirme=", () => {
    const periods = buildStandalonePeriodSummaries(
      BASE_PERIODS,
      SAMPLE_ASSIGNMENTS,
      NOW,
    );
    const iterations = [
      {
        id: "9",
        title: "Bahar 2027 Dönemi",
        status: "active" as const,
        statusLabel: "Açık",
        startsAt: "2027-02-15T00:00:00+03:00",
        endsAt: "2027-06-30T23:59:00+03:00",
      },
      {
        id: "8",
        title: "Güz 2026 Dönemi",
        status: "active" as const,
        statusLabel: "Açık",
        startsAt: "2026-09-01T00:00:00+03:00",
        endsAt: "2027-01-31T23:59:00+03:00",
      },
    ];
    const html = renderToStaticMarkup(
      <StandaloneCompletionView
        data={{
          iterations,
          selectedIteration: iterations[1],
          periods,
          selectedDetail: null,
        }}
        viewTabs={<CompletionViewTabs activeView="bagimsiz" selectedIterationId="8" />}
      />,
    );

    expect(html).toContain('href="/ilerleme?gorunum=bagimsiz&amp;donem=9"');
    expect(html).toContain("Güz 2026 Dönemi");
    expect(html).toContain("Bahar 2027 Dönemi");
    expect(html).toContain("Genel Program Anketi");
    expect(html).toContain("Öz, Akran, Mentor → Üye");
    expect(html).toContain("%50");
    expect(html).toContain("2/4");
    expect(html).toContain("3 gün kaldı");
    expect(html).toContain(
      `href="/ilerleme?gorunum=bagimsiz&amp;donem=8&amp;degerlendirme=${PERIOD_OPEN}"`,
    );
  });

  it("renders person-level status, back link preserving ?donem=, and reminder actions for active periods", () => {
    const periods = buildStandalonePeriodSummaries(
      [BASE_PERIODS[2]],
      SAMPLE_ASSIGNMENTS,
      NOW,
    );
    const selectedIteration = {
      id: "8",
      title: "Güz 2026 Dönemi",
      status: "active" as const,
      statusLabel: "Açık",
      startsAt: "2026-09-01T00:00:00+03:00",
      endsAt: "2027-01-31T23:59:00+03:00",
    };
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
        data={{
          iterations: [selectedIteration],
          selectedIteration,
          periods,
          selectedDetail,
        }}
        viewTabs={<CompletionViewTabs activeView="bagimsiz" selectedIterationId="8" />}
      />,
    );

    expect(html).toContain("Listeye dön");
    expect(html).toContain('href="/ilerleme?gorunum=bagimsiz&amp;donem=8"');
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
      [BASE_PERIODS[0]],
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
      <StandaloneCompletionView
        data={{
          iterations: [],
          selectedIteration: null,
          periods,
          selectedDetail,
        }}
      />,
    );

    expect(html).not.toContain("Hepsine hatırlat");
    expect(html).not.toContain("için hatırlatma gönder");
  });
});
