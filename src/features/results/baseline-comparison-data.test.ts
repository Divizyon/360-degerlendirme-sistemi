import { describe, expect, it } from "vitest";

import type { ServerClient } from "@/lib/auth/guard";

import { listPeriodScores } from "./baseline-comparison-data";

function clientReturning(rows: unknown[]): ServerClient {
  return {
    schema: () => ({ rpc: async () => ({ data: rows, error: null }) }),
  } as unknown as ServerClient;
}

const row = (raterType: string) => ({
  participant_id: "p1",
  rater_type: raterType,
  rater_key: "k1",
  competency_id: "c1",
  period_question_id: "q1",
  score: "4",
  rater_id: null,
});

describe("listPeriodScores", () => {
  it("skips relations outside RATER_TYPES instead of failing the page", async () => {
    const rows = await listPeriodScores(
      clientReturning([row("self"), row("lead"), row("progress_survey"), row("technical_lead"), row("mentor")]),
      "period-1",
    );
    expect(rows.map((r) => r.rater_type)).toEqual(["self", "mentor"]);
    expect(rows[0]).toMatchObject({ participant_id: "p1", score: 4 });
  });
});
