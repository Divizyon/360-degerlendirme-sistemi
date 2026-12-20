import { describe, expect, it } from "vitest";

import type { RateeView } from "./load-peer-review-records";
import { buildPeerReviewNetwork, computeNumericAverage, flattenEvaluationRows } from "./network";

describe("computeNumericAverage", () => {
  it("averages 1-5 answers and ignores text answers", () => {
    const avg = computeNumericAverage([
      { position: 1, question: "S1", competency: "İletişim", answer: "4" },
      { position: 2, question: "S2", competency: "İletişim", answer: "5" },
      { position: 3, question: "S3", competency: "İletişim", answer: "Çok iyiydi" },
    ]);
    expect(avg).toBe(4.5);
  });

  it("returns null when there are no 1-5 answers", () => {
    expect(
      computeNumericAverage([{ position: 1, question: "S1", competency: null, answer: "Yorum" }]),
    ).toBeNull();
  });
});

describe("buildPeerReviewNetwork", () => {
  it("creates nodes, edges, and received counts from ratees", () => {
    const ratees: RateeView[] = [
      {
        rateeId: "u2",
        rateeName: "Mert Aydın",
        evaluations: [
          {
            assignmentId: "a1",
            raterName: "Elif Kaya",
            completedAt: "2026-12-17T10:00:00Z",
            answers: [{ position: 1, question: "S1", competency: "İletişim", answer: "4" }],
          },
          {
            assignmentId: "a2",
            raterName: "Zeynep Arslan",
            completedAt: "2026-12-17T11:00:00Z",
            answers: [],
          },
        ],
      },
    ];
    const rows = flattenEvaluationRows(ratees);
    expect(rows).toHaveLength(2);
    const network = buildPeerReviewNetwork(rows);
    expect(network.nodes.map((n) => [n.name, n.receivedCount])).toEqual([
      ["Elif Kaya", 0],
      ["Mert Aydın", 2],
      ["Zeynep Arslan", 0],
    ]);
    expect(network.edges).toEqual([
      { fromIndex: 0, toIndex: 1 },
      { fromIndex: 2, toIndex: 1 },
    ]);
  });
});
