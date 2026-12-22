import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  filterReceived,
  NO_MATCH_TEXT,
  parseAnswerFilters,
  questionView,
  type AnswerFilters,
} from "./person-answer-filters";
import { HIDDEN_RELATION_TEXT, type ReceivedAnswer, type ReceivedPeriod } from "./person-answers";
import { ANSWERS_LOAD_FAILED, NO_ANSWERS_TEXT, PersonAnswersSection } from "./person-answers-section";

const scored = (questionId: string, position: number, score: number, competencyId = "c-a"): ReceivedAnswer => ({
  questionId,
  position,
  question: questionId === "q1" ? "Hazırlıklı gelir" : "Açık konuşur",
  answer: String(score),
  competencyId,
  kind: "scored",
  score,
});
const open = (text: string): ReceivedAnswer => ({
  questionId: "q9",
  position: 9,
  question: "En güçlü yönü nedir?",
  answer: text,
  competencyId: null,
  kind: "open",
  score: null,
});

const PERIOD: ReceivedPeriod = {
  periodId: "p1",
  title: "Sprint 2 · Marketplace",
  round: 2,
  relations: [
    { raterType: "self", hidden: false, forms: [{ formNo: 1, answers: [scored("q1", 1, 4), scored("q2", 2, 2, "c-b")] }] },
    {
      raterType: "teammate",
      hidden: false,
      forms: [
        { formNo: 1, answers: [scored("q1", 1, 3), open("Net konuşuyor")] },
        { formNo: 2, answers: [scored("q1", 1, 5), open("Hazırlıklı")] },
        { formNo: 3, answers: [scored("q1", 1, 4)] },
      ],
    },
    { raterType: "mentor", hidden: false, forms: [{ formNo: 1, answers: [scored("q1", 1, 5)] }] },
  ],
};
const ALL: AnswerFilters = parseAnswerFilters({});
const props = (answers: ReceivedPeriod | null, filters: AnswerFilters = ALL) => ({
  answers,
  filters,
  competencies: [
    { id: "c-a", name: "İletişim" },
    { id: "c-b", name: "Takım" },
  ],
  hrefWith: (change: Partial<AnswerFilters>) => `?f=${JSON.stringify(change)}`,
  keep: [["sprint", "1"]] as [string, string][],
});

describe("answer filters (URL)", () => {
  it("reads type, competency, query, kind and view; the question view is the default", () => {
    expect(parseAnswerFilters({})).toEqual({ type: null, competency: null, query: "", kind: null, view: "soru" });
    expect(parseAnswerFilters({ tur: "teammate", yetkinlik: "c-a", q: " hazır ", tip: "acik", gorunum: "form" })).toEqual({
      type: "teammate",
      competency: "c-a",
      query: "hazır",
      kind: "acik",
      view: "form",
    });
    expect(parseAnswerFilters({ tur: "x", tip: "y", gorunum: "z" })).toMatchObject({ type: null, kind: null, view: "soru" });
  });

  it("filters by type, competency, question text and kind; empty forms drop out", () => {
    const peers = filterReceived(PERIOD, { ...ALL, type: "teammate" });
    expect(peers.relations.map((r) => r.raterType)).toEqual(["teammate"]);
    expect(filterReceived(PERIOD, { ...ALL, competency: "c-b" }).relations.map((r) => r.raterType)).toEqual(["self"]);
    const openOnly = filterReceived(PERIOD, { ...ALL, kind: "acik" });
    expect(openOnly.relations).toHaveLength(1);
    expect(openOnly.relations[0].forms.map((f) => f.formNo)).toEqual([1, 2]);
    expect(filterReceived(PERIOD, { ...ALL, query: "AÇIK" }).relations.map((r) => r.raterType)).toEqual(["self"]);
  });
});

describe("questionView (soru bazında)", () => {
  it("writes each question once, with answers per relation and the average of scored answers", () => {
    const [q1, q2, q9] = questionView(PERIOD);
    expect(q1.byRelation).toEqual([
      { raterType: "self", answers: ["4"] },
      { raterType: "teammate", answers: ["3", "5", "4"] },
      { raterType: "mentor", answers: ["5"] },
    ]);
    expect(q1.average).toBeCloseTo(4.2);
    expect(q2.average).toBe(2);
    expect(q9.kind).toBe("open");
    expect(q9.average).toBeNull();
  });
});

describe("PersonAnswersSection", () => {
  it("question view: question once, 'Öz 4 · Akran 3, 5, 4 · Mentor 5', average, open answers as a list", () => {
    const html = renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD)} />);
    expect(html.match(/Hazırlıklı gelir/g)).toHaveLength(1);
    expect(html).toMatch(/Öz <\/span><b[^>]*>4<\/b>.*Akran <\/span><b[^>]*>3, 5, 4<\/b>.*Mentor <\/span><b[^>]*>5<\/b>/);
    expect(html).toContain("4,2");
    expect(html).toContain("<li class=\"whitespace-pre-line\">Net konuşuyor</li>");
    expect(html).toContain("İletişim");
  });

  it("form view: one closed section per type with the form count; never a rater name", () => {
    const html = renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD, { ...ALL, view: "form" })} />);
    expect(html.match(/<details/g)).toHaveLength(3);
    expect(html).not.toContain("<details open");
    expect(html).toContain("Akran <span class=\"font-normal text-[var(--text-secondary)]\">· 3 form</span>");
    expect(html).toContain("Akran · Form 2");
  });

  it("shows the filter bar, the threshold note, no-match and load error", () => {
    const html = renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD)} />);
    expect(html).toContain('data-slot="answer-filters"');
    expect(html).toContain("Soru ara");
    expect(html).toContain('name="sprint"');

    const hidden: ReceivedPeriod = { ...PERIOD, relations: [{ raterType: "teammate", hidden: true, forms: [] }] };
    expect(renderToStaticMarkup(<PersonAnswersSection {...props(hidden)} />)).toContain(HIDDEN_RELATION_TEXT);
    expect(renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD, { ...ALL, query: "yok böyle" })} />)).toContain(NO_MATCH_TEXT);
    expect(renderToStaticMarkup(<PersonAnswersSection {...props({ ...PERIOD, relations: [] })} />)).toContain(NO_ANSWERS_TEXT);
    expect(renderToStaticMarkup(<PersonAnswersSection {...props(null)} />)).toContain(ANSWERS_LOAD_FAILED);
  });
});
