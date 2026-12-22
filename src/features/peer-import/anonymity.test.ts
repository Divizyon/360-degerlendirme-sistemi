// T2.2.1-2 (AC3, AC4): aktarılan akran cevapları sistemdeki anonimlik kurallarıyla
// sonuca girer. Aktarım akran görevini değerlendiren kimliğiyle ya da boş (anonim)
// açar; sonuç hesaplaması bu görevleri sistemde doldurulmuş akran formlarıyla aynı
// yoldan okur (deg360.get_period_scores). Bu test o yolu baştan sona saf
// fonksiyonlarla izler.
//
// Veritabanı tarafındaki garantiler (divizyon-veri):
// - get_period_scores ve get_period_comments akranda rater_id döndürmez
//   (tests/degerlendirme/mentor_kimligi.test.sql).
// - rater_key = md5(coalesce(rater_id, assignment.id) || dönem): anonim her görev
//   ayrı bir değerlendirici sayılır; kimlik anahtardan çıkarılamaz.
// - Değerlendiren kimliği (assignments.rater_id, import_rows.raw) yalnızca program
//   ekibinin okuyabildiği tablolardadır; katılımcı yalnızca kendi değerlendirici
//   olduğu görevi görür (20_own_rows.sql).
import { describe, expect, it } from "vitest";

import { calculateCompetencyResults } from "@/features/results/calculate-results";
import { type PeriodScoreRow, toAnswerInputs } from "@/features/results/period-scores";
import { toParticipantResultRows } from "@/features/results/result-rows";

import { matchPeerAssignments, missingPeerAssignments, type PeerAssignment, type PeerPair } from "./assignments";

const PERIOD = "period-peer";

/** insert_assignments'ı taklit eder: her yeni görev cevapsız ("pending") açılır. */
function openAssignments(pairs: PeerPair[]): PeerAssignment[] {
  return missingPeerAssignments(pairs, []).map((input, index) => ({
    id: `a-${index + 1}`,
    rater_id: input.rater_id,
    ratee_id: input.ratee_id,
    status: "pending",
  }));
}

/** get_period_scores'un akran satırı: kimlik yok, anahtar görevden ya da değerlendirenden. */
function scoreRow(assignment: PeerAssignment, score: number): PeriodScoreRow {
  return {
    participant_id: assignment.ratee_id,
    rater_type: "teammate",
    rater_key: `key:${assignment.rater_id ?? assignment.id}`,
    competency_id: "c-sorumluluk",
    period_question_id: "q1",
    score,
    rater_id: null,
  };
}

function resultFor(pairs: PeerPair[], scores: number[]) {
  const assignments = openAssignments(pairs);
  const byRow = matchPeerAssignments(pairs, assignments);
  const rows = pairs.map((pair, index) => {
    const assignment = assignments.find((a) => a.id === byRow.get(pair.rowNumber));
    if (assignment === undefined) throw new Error("missing assignment");
    return scoreRow(assignment, scores[index] ?? 0);
  });
  // Hesaplama her ilişki için satır yazar (değerlendirmesi olmayanlar boş); burada akran satırı incelenir.
  return toParticipantResultRows(calculateCompetencyResults(toAnswerInputs(rows)), { periodId: PERIOD, levels: [] }).filter(
    (row) => row.rater_type === "teammate",
  );
}

describe("imported peer answers and anonymity", () => {
  it("keeps the rater empty for anonymous rows; no identity is made up (AC3)", () => {
    const assignments = openAssignments([{ rowNumber: 2, raterId: null, rateeId: "p-ayse" }]);
    expect(assignments).toEqual([{ id: "a-1", rater_id: null, ratee_id: "p-ayse", status: "pending" }]);
  });

  it("counts each anonymous row as a separate rater and writes no rater identity (AC4)", () => {
    const rows = resultFor(
      [
        { rowNumber: 2, raterId: "p-mehmet", rateeId: "p-ayse" },
        { rowNumber: 3, raterId: null, rateeId: "p-ayse" },
        { rowNumber: 4, raterId: null, rateeId: "p-ayse" },
      ],
      [4, 3, 5],
    );

    expect(rows).toEqual([
      expect.objectContaining({ rater_type: "teammate", rater_id: null, avg_score: 4, rater_count: 3, hidden_by_threshold: false }),
    ]);
  });

  // PO, 22 Aralık 2026: en az 3 değerlendirici şartı kalktı; aktarılan akran sonucu da sistem formu gibi görünür.
  it.each([
    [1, [{ rowNumber: 2, raterId: "p-mehmet", rateeId: "p-ayse" }], [4], 4],
    [
      2,
      [
        { rowNumber: 2, raterId: "p-mehmet", rateeId: "p-ayse" },
        { rowNumber: 3, raterId: null, rateeId: "p-ayse" },
      ],
      [4, 2],
      3,
    ],
  ])("shows the peer result with %s rater(s), as for system forms, without any rater identity (AC4)", (count, raters, scores, average) => {
    const rows = resultFor(raters, scores);

    expect(rows).toEqual([
      expect.objectContaining({ rater_id: null, avg_score: average, rater_count: count, hidden_by_threshold: false }),
    ]);
    expect(JSON.stringify(rows)).not.toContain("p-mehmet");
  });
});
