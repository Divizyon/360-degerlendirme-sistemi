import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./question-bank-picker-actions", () => ({ loadQuestionPickerAction: vi.fn() }));

import type { BankQuestionRow } from "./question-bank";
import { pickerTitle, QuestionPickerPanel } from "./question-bank-picker";
import {
  filterPickerQuestions,
  initialPickerFilter,
  loadQuestionPicker,
  pickerDataFor,
  toggleSelection,
  type LoadQuestionPickerDeps,
  type QuestionPickerData,
} from "./question-bank-picker-data";

const COMPETENCIES = [
  { id: "c-ilet", name: "İletişim", isActive: true },
  { id: "c-ekip", name: "Ekip çalışması", isActive: true },
  { id: "c-eski", name: "Eski yetkinlik", isActive: false },
  { id: "c-bos", name: "Sorusuz", isActive: true },
];

function row(over: Partial<BankQuestionRow> & { id: string }): BankQuestionRow {
  return {
    body: `Soru ${over.id}`,
    competencyId: "c-ilet",
    questionType: "scale",
    raterTypes: ["self", "teammate"],
    options: null,
    archivedAt: null,
    commentKind: null,
    ...over,
  };
}

const ROWS: BankQuestionRow[] = [
  row({ id: "q1" }),
  row({ id: "q2", competencyId: "c-ekip", questionType: "open_ended", raterTypes: ["mentor"] }),
  row({ id: "q3", questionType: "multiple_choice", raterTypes: ["teammate"], options: [{ label: "A", score: null }] }),
  row({ id: "arsiv", archivedAt: "2026-12-01T00:00:00Z" }),
  row({ id: "pasif", competencyId: "c-eski" }),
  row({ id: "dy", questionType: "true_false" }),
  row({ id: "iliskisiz", raterTypes: ["bilinmeyen"] }),
];

function deps(over: Partial<LoadQuestionPickerDeps> = {}): LoadQuestionPickerDeps {
  return {
    authorize: async () => ({ ok: true, userId: "u1" }),
    listActiveBankQuestions: async () => ROWS,
    listCompetencies: async () => COMPETENCIES,
    ...over,
  };
}

async function loaded(): Promise<QuestionPickerData> {
  const result = await loadQuestionPicker(deps());
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

describe("loadQuestionPicker", () => {
  it("offers only active questions of form types with a used competency and a relation", async () => {
    const data = await loaded();
    expect(data.questions.map((q) => q.id)).toEqual(["q1", "q2", "q3"]);
    expect(data.questions[0].relations).toEqual(["self", "teammate"]);
    // Only active competencies that have an offered question, by name (Turkish order).
    expect(data.competencies.map((c) => c.name)).toEqual(["Ekip çalışması", "İletişim"]);
  });

  it("checks permission before reading anything", async () => {
    const listActiveBankQuestions = vi.fn(async () => ROWS);
    const result = await loadQuestionPicker(
      deps({ authorize: async () => ({ ok: false, message: "Yetkin yok." }), listActiveBankQuestions }),
    );
    expect(result).toEqual({ ok: false, message: "Yetkin yok." });
    expect(listActiveBankQuestions).not.toHaveBeenCalled();
  });

  it("turns a read failure into the load message", async () => {
    const logError = vi.fn();
    const result = await loadQuestionPicker(
      deps({ listCompetencies: async () => Promise.reject(new Error("boom")), logError }),
    );
    expect(result.ok).toBe(false);
    expect(logError).toHaveBeenCalled();
  });
});

describe("picker filter and selection", () => {
  it("starts on the evaluation type's relation and filters by every field", async () => {
    const { questions } = await loaded();
    expect(initialPickerFilter(["teammate"])).toEqual({ competencyId: "", questionType: "", relation: "teammate" });
    expect(initialPickerFilter([]).relation).toBe("");

    const ids = (filter: Parameters<typeof filterPickerQuestions>[1]) =>
      filterPickerQuestions(questions, filter).map((q) => q.id);
    expect(ids(initialPickerFilter(["teammate"]))).toEqual(["q1", "q3"]);
    expect(ids(initialPickerFilter(["mentor", "member_to_mentor"]))).toEqual(["q2"]);
    expect(ids({ competencyId: "c-ilet", questionType: "multiple_choice", relation: "" })).toEqual(["q3"]);
    expect(ids(initialPickerFilter([]))).toEqual(["q1", "q2", "q3"]);
  });

  it("offers only questions with one of the type's relations, and their competencies", async () => {
    const data = await loaded();
    const mentor = pickerDataFor(data, ["mentor", "member_to_mentor"]);
    expect(mentor.questions.map((q) => q.id)).toEqual(["q2"]);
    expect(mentor.competencies.map((c) => c.name)).toEqual(["Ekip çalışması"]);
    expect(pickerDataFor(data, ["self"]).questions.map((q) => q.id)).toEqual(["q1"]);
    expect(pickerDataFor(data, []).questions).toEqual([]);
  });

  it("toggles ids in pick order without duplicates", () => {
    expect(toggleSelection(["a"], "b", true)).toEqual(["a", "b"]);
    expect(toggleSelection(["a", "b"], "a", true)).toEqual(["a", "b"]);
    expect(toggleSelection(["a", "b"], "a", false)).toEqual(["b"]);
  });
});

describe("QuestionPickerPanel", () => {
  it("shows the filters, the questions for the type's relation, the count and the buttons", async () => {
    const data = await loaded();
    const html = renderToStaticMarkup(
      <QuestionPickerPanel data={data} relations={["teammate"]} selectedIds={["q3"]} onConfirm={() => {}} onCancel={() => {}} />,
    );

    expect(html).toContain('aria-label="Yetkinlik, tür ve ilişki filtresi"');
    expect(html).toContain("Tüm yetkinlikler");
    expect(html).not.toContain("Eski yetkinlik");
    expect(html).toContain("Tüm türler");
    expect(html).not.toContain("Doğru / yanlış");
    // The relation filter opens on the type's relation.
    expect(html).toMatch(/<option value="teammate" selected="">Akran<\/option>/);

    expect(html.match(/data-slot="picker-question"/g)).toHaveLength(2);
    expect(html).toContain("Soru q1");
    expect(html).toContain("Soru q3");
    expect(html).not.toContain("Soru q2");
    // Already chosen ones open ticked.
    expect(html).toMatch(/id="picker-question-q3"[^>]*checked=""/);
    expect(html).not.toMatch(/id="picker-question-q1"[^>]*checked=""/);

    expect(html).toContain("1 soru seçildi");
    expect(html).toMatch(/>Vazgeç<\/button>/);
    expect(html).toMatch(/>Ekle<\/button>/);
  });

  it("says when nothing fits the filter", async () => {
    const ready = await loaded();
    // The only mentor question is Üye → Mentor; the window opens on Mentor → Üye.
    const questions = ready.questions.map((q) => (q.id === "q2" ? { ...q, relations: ["member_to_mentor" as const] } : q));
    const data = { ...ready, questions };
    const html = renderToStaticMarkup(
      <QuestionPickerPanel data={data} relations={["mentor", "member_to_mentor"]} selectedIds={[]} onConfirm={() => {}} onCancel={() => {}} />,
    );
    expect(html).toContain("Bu filtreye uyan soru yok.");
    expect(html).toContain("0 soru seçildi");
    // Only the type's relations can be filtered on.
    expect(html).toContain("Tüm ilişkiler");
    expect(html).toContain('value="member_to_mentor"');
    expect(html).not.toContain('value="self"');
  });

  it("titles the window with the relation", () => {
    expect(pickerTitle(["mentor", "member_to_mentor"])).toBe("Soru seç · Mentor → Üye");
    expect(pickerTitle([])).toBe("Soru seç");
  });
});
