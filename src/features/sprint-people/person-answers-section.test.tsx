import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  filterReceived,
  NO_MATCH_TEXT,
  parseAnswerFilters,
  questionView,
  type AnswerFilters,
} from "./person-answer-filters";
import { type ReceivedAnswer, type ReceivedPeriod } from "./person-answers";
import { ANSWERS_LOAD_FAILED, NO_ANSWERS_TEXT, PersonAnswersSection } from "./person-answers-section";

/** Visible text of the rendered markup: tags are dropped until none is left (one pass could leave a tag behind). */
function textOf(html: string): string {
  let text = html.replace(/<!-- -->/g, "");
  let previous;
  do {
    previous = text;
    text = text.replace(/<[^>]*>/g, "");
  } while (text !== previous);
  return text;
}

const scored = (
  questionId: string,
  position: number,
  score: number,
  competencyId = "c-a",
  durationMs: number | null = null,
): ReceivedAnswer => ({
  questionId,
  position,
  question: questionId === "q1" ? "Hazırlıklı gelir" : "Açık konuşur",
  answer: String(score),
  competencyId,
  kind: "scored",
  score,
  durationMs,
});
const open = (text: string, durationMs: number | null = null): ReceivedAnswer => ({
  questionId: "q9",
  position: 9,
  question: "En güçlü yönü nedir?",
  answer: text,
  competencyId: null,
  kind: "open",
  score: null,
  durationMs,
});

const PERIOD: ReceivedPeriod = {
  periodId: "p1",
  title: "Sprint 2 · Marketplace",
  round: 2,
  relations: [
    { raterType: "self", forms: [{ formNo: 1, answers: [scored("q1", 1, 4), scored("q2", 2, 2, "c-b")], durationMs: null }] },
    {
      raterType: "teammate",
      forms: [
        { formNo: 1, answers: [scored("q1", 1, 3, "c-a", 12_000), open("Net konuşuyor", 45_000)], durationMs: 197_000 },
        { formNo: 2, answers: [scored("q1", 1, 5, "c-a", 40 * 60_000), open("Hazırlıklı")], durationMs: null },
        { formNo: 3, answers: [scored("q1", 1, 4)], durationMs: null },
      ],
    },
    { raterType: "mentor", forms: [{ formNo: 1, answers: [scored("q1", 1, 5)], durationMs: null }] },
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
      { raterType: "self", answers: [{ text: "4", durationMs: null }] },
      {
        raterType: "teammate",
        answers: [
          { text: "3", durationMs: 12_000 },
          { text: "5", durationMs: 40 * 60_000 },
          { text: "4", durationMs: null },
        ],
      },
      { raterType: "mentor", answers: [{ text: "5", durationMs: null }] },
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
    const text = textOf(html);
    expect(text).toContain("Öz 4 · Akran 3 · 12 sn, 5 · 30+ dk, 4 · Mentor 5");
    expect(html).toContain("4,2");
    expect(html).toContain("<li class=\"whitespace-pre-line wrap-anywhere\">Net konuşuyor<span");
    expect(html).toContain("İletişim");
  });

  it("form view: one closed section per type with the form count; never a rater name", () => {
    const html = renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD, { ...ALL, view: "form" })} />);
    expect(html.match(/<details/g)).toHaveLength(3);
    expect(html).not.toContain("<details open");
    expect(html).toContain("Akran <span class=\"font-normal text-[var(--text-secondary)]\">· 3 form</span>");
    expect(html).toContain("Akran · Form 2");
  });

  it("shows the filter bar, no-match, empty and load error; no peer threshold note", () => {
    const html = renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD)} />);
    expect(html).toContain('data-slot="answer-filters"');
    expect(html).toContain("Soru ara");
    expect(html).toContain('name="sprint"');

    expect(html).not.toContain("akran değerlendirmesi tamamlanmadığı");
    expect(renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD, { ...ALL, query: "yok böyle" })} />)).toContain(NO_MATCH_TEXT);
    expect(renderToStaticMarkup(<PersonAnswersSection {...props({ ...PERIOD, relations: [] })} />)).toContain(NO_ANSWERS_TEXT);
    expect(renderToStaticMarkup(<PersonAnswersSection {...props(null)} />)).toContain(ANSWERS_LOAD_FAILED);
  });
  it("süre: cevabın yanında kısa süre, soru başına ortalama, form başlığında toplam; süre yoksa yazılmaz", () => {
    const question = textOf(renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD)} />));
    expect(question).toContain("Akran 3 · 12 sn, 5 · 30+ dk, 4");
    expect(question).toContain("Net konuşuyor · 45 sn");
    // Ortalama sınırlı değerlerden: 12 sn ile 30 dk → 15 dk 6 sn. Süresi olmayan sorularda ortalama süre yok.
    expect(question).toContain("Ort. süre 15 dk 6 sn");
    expect(question.match(/Ort\. süre/g)).toHaveLength(2);
    const form = textOf(renderToStaticMarkup(<PersonAnswersSection {...props(PERIOD, { ...ALL, view: "form" })} />));
    expect(form).toContain("Akran · Form 1 · Toplam süre 3 dk 17 sn");
    expect(form.match(/Toplam süre/g)).toHaveLength(1);
    expect(form).toContain("Net konuşuyor · 45 sn");
  });
});
