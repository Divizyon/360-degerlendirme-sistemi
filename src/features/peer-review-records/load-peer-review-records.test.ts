import { describe, expect, it, vi } from "vitest";

import {
  buildRateeViews,
  formatAnswer,
  loadPeerReviewRecords,
  type PeerReviewRecordsDeps,
  type RecordRow,
} from "./load-peer-review-records";
import { PEER_REVIEW_RECORDS_MESSAGES as M } from "./rules";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const A1 = "a1";
const A2 = "a2";

function row(overrides: Partial<RecordRow> = {}): RecordRow {
  return {
    assignment_id: A1,
    rater_id: "r1",
    ratee_id: "p1",
    completed_at: "2026-12-10T10:00:00Z",
    period_question_id: "q1",
    question_position: 1,
    option_id: null,
    score: null,
    text_answer: null,
    cannot_evaluate: false,
    ...overrides,
  };
}

function deps(overrides: Partial<PeerReviewRecordsDeps> = {}): PeerReviewRecordsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: "me" })),
    hasAccess: vi.fn(async () => true),
    logDenied: vi.fn(async () => {}),
    listPeriods: vi.fn(async () => [
      { id: P1, title: "Eski dönem", starts_at: "2026-11-01T00:00:00Z" },
      { id: P2, title: "Yeni dönem", starts_at: "2026-12-01T00:00:00Z" },
    ]),
    getRecords: vi.fn(async () => [
      row({ period_question_id: "q2", question_position: 2, text_answer: " Yorum " }),
      row({ option_id: "o1", score: 4 }),
      row({ assignment_id: A2, rater_id: "r2", period_question_id: null, question_position: null }),
    ]),
    listQuestions: vi.fn(async () => [
      { id: "q1", body: "Puanlı soru", position: 1, competencyName: "İletişim" },
      { id: "q2", body: "Açık uçlu", position: 2, competencyName: null },
    ]),
    listOptions: vi.fn(async () => [{ id: "o1", label: "Katılıyorum" }]),
    listUsers: vi.fn(async () => [
      { id: "p1", name: "Deniz", surname: "Yılmaz" },
      { id: "r1", name: "Zeynep", surname: "Ak" },
      { id: "r2", name: "Ali", surname: "Can" },
    ]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("formatAnswer", () => {
  const labels = new Map([
    ["o1", "Katılıyorum"],
    ["o2", "Kısmen"],
  ]);

  it("değerlendiremiyorum diğer her şeyin önüne geçer", () => {
    expect(formatAnswer([row({ cannot_evaluate: true, score: 3 })], labels)).toBe(M.cannotEvaluate);
  });

  it("seçenek etiketi ve puanı birlikte gösterir", () => {
    expect(formatAnswer([row({ option_id: "o1", score: 4 })], labels)).toBe("Katılıyorum (4)");
  });

  it("çoklu seçimde etiketleri birleştirir", () => {
    expect(formatAnswer([row({ option_id: "o1" }), row({ option_id: "o2" })], labels)).toBe("Katılıyorum, Kısmen");
  });

  it("yalnız puanı Türkçe sayı biçimiyle gösterir", () => {
    expect(formatAnswer([row({ score: 3.5 })], labels)).toBe("3,5");
  });

  it("metni kırpar, boşsa 'Yanıt yok' der", () => {
    expect(formatAnswer([row({ text_answer: "  Metin " })], labels)).toBe("Metin");
    expect(formatAnswer([row({ text_answer: "   " })], labels)).toBe(M.emptyAnswer);
  });
});

describe("buildRateeViews", () => {
  it("değerlendirilen ve değerlendiren adına göre sıralar, soruları sırasına dizer", () => {
    const views = buildRateeViews(
      [
        row({ ratee_id: "p2", rater_id: "r1" }),
        row({ assignment_id: A2, ratee_id: "p1", rater_id: "r2", period_question_id: "q2", question_position: 2 }),
        row({ assignment_id: A2, ratee_id: "p1", rater_id: "r2", period_question_id: "q1", score: 5 }),
        row({ assignment_id: "a3", ratee_id: "p1", rater_id: "r1", score: 2 }),
      ],
      [
        { id: "q1", body: "Bir", position: 1, competencyName: null },
        { id: "q2", body: "İki", position: 2, competencyName: null },
      ],
      new Map(),
      [
        { id: "p1", name: "Ayşe", surname: null },
        { id: "p2", name: "Çağla", surname: null },
        { id: "r1", name: "Şule", surname: null },
        { id: "r2", name: "Can", surname: null },
      ],
    );
    expect(views.map((view) => view.rateeName)).toEqual(["Ayşe", "Çağla"]);
    expect(views[0].evaluations.map((evaluation) => evaluation.raterName)).toEqual(["Can", "Şule"]);
    expect(views[0].evaluations[0].answers.map((answer) => answer.question)).toEqual(["Bir", "İki"]);
  });

  it("adı bilinmeyen kişi ve silinmiş soru boş kalmaz", () => {
    const [view] = buildRateeViews([row()], [], new Map(), []);
    expect(view.rateeName).toBe(M.unknownPerson);
    expect(view.evaluations[0].answers[0].question).toBe(M.unknownQuestion);
  });
});

describe("loadPeerReviewRecords", () => {
  it("dönem verilmezse en yeni dönemi açar ve kayıtları gruplar (AC2)", async () => {
    const d = deps();
    const result = await loadPeerReviewRecords(d, undefined);
    expect(d.getRecords).toHaveBeenCalledWith(P2);
    expect(result).toMatchObject({ ok: true, data: { kind: "ok", selectedPeriodId: P2 } });
    if (!result.ok || result.data.kind !== "ok") throw new Error("ok bekleniyordu");
    expect(result.data.periods.map((period) => period.title)).toEqual(["Yeni dönem", "Eski dönem"]);
    const [ratee] = result.data.ratees;
    expect(ratee.rateeName).toBe("Deniz Yılmaz");
    expect(ratee.evaluations.map((evaluation) => evaluation.raterName)).toEqual(["Ali Can", "Zeynep Ak"]);
    // Yanıtsız tamamlanmış atama boş listeyle gelir.
    expect(ratee.evaluations[0].answers).toEqual([]);
    expect(ratee.evaluations[1].answers).toEqual([
      { position: 1, question: "Puanlı soru", competency: "İletişim", answer: "Katılıyorum (4)" },
      { position: 2, question: "Açık uçlu", competency: null, answer: "Yorum" },
    ]);
  });

  it("rol kontrolünden geçemeyen kişiye mesajı döner, başka bir şey okumaz", async () => {
    const d = deps({ authorize: vi.fn(async () => ({ ok: false as const, message: "Yetkiniz yok." })) });
    expect(await loadPeerReviewRecords(d, P1)).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(d.authorize).toHaveBeenCalledWith(P1);
    expect(d.hasAccess).not.toHaveBeenCalled();
    expect(d.getRecords).not.toHaveBeenCalled();
  });

  it("akran inceleme yetkisi yoksa reddeder ve reddi kayda yazar (AC1, AC6)", async () => {
    const d = deps({ hasAccess: vi.fn(async () => false) });
    expect(await loadPeerReviewRecords(d, P1)).toEqual({ ok: false, message: M.noAccess });
    expect(d.logDenied).toHaveBeenCalledWith(P1);
    expect(d.listPeriods).not.toHaveBeenCalled();
    expect(d.getRecords).not.toHaveBeenCalled();
  });

  it("geçersiz dönem kimliği kayda yazılmaz, sayfa bulunamadı olur", async () => {
    const denied = deps({ hasAccess: vi.fn(async () => false) });
    await loadPeerReviewRecords(denied, "abc");
    expect(denied.logDenied).toHaveBeenCalledWith(null);

    const d = deps();
    expect(await loadPeerReviewRecords(d, "abc")).toEqual({ ok: true, data: { kind: "not-found" } });
    expect(d.getRecords).not.toHaveBeenCalled();
  });

  it("listede olmayan dönem bulunamadı olur", async () => {
    const d = deps();
    const other = "33333333-3333-4333-8333-333333333333";
    expect(await loadPeerReviewRecords(d, other)).toEqual({ ok: true, data: { kind: "not-found" } });
  });

  it("dönem yoksa boş durum döner", async () => {
    const d = deps({ listPeriods: vi.fn(async () => []) });
    expect(await loadPeerReviewRecords(d, undefined)).toEqual({ ok: true, data: { kind: "no-periods" } });
  });

  it("yetki arada geri alınırsa veritabanının reddi de kayda geçer", async () => {
    const d = deps({ getRecords: vi.fn(async () => Promise.reject(Object.assign(new Error("x"), { code: "42501" }))) });
    expect(await loadPeerReviewRecords(d, P1)).toEqual({ ok: false, message: M.noAccess });
    expect(d.logDenied).toHaveBeenCalledWith(P1);
  });

  it("veritabanının dönem bulunamadı hatası sayfa bulunamadı olur", async () => {
    const d = deps({ getRecords: vi.fn(async () => Promise.reject(Object.assign(new Error("x"), { code: "P0002" }))) });
    expect(await loadPeerReviewRecords(d, P1)).toEqual({ ok: true, data: { kind: "not-found" } });
  });

  it("beklenmeyen hata teknik ayrıntı göstermez, sunucu kaydına gider", async () => {
    const error = new Error("bağlantı koptu");
    const d = deps({ listQuestions: vi.fn(async () => Promise.reject(error)) });
    expect(await loadPeerReviewRecords(d, P1)).toEqual({ ok: false, message: M.loadFailed });
    expect(d.logError).toHaveBeenCalledWith(error);
  });

  it("kayıt yoksa soru, seçenek ve kişi okunmaz", async () => {
    const d = deps({ getRecords: vi.fn(async () => []) });
    expect(await loadPeerReviewRecords(d, P1)).toMatchObject({ ok: true, data: { kind: "ok", ratees: [] } });
    expect(d.listQuestions).not.toHaveBeenCalled();
    expect(d.listOptions).not.toHaveBeenCalled();
    expect(d.listUsers).not.toHaveBeenCalled();
  });
});
