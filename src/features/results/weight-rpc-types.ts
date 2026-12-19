// REV23 – local types for the period weight RPCs (REV24, divizyon-veri; Opus 2).
// Until the data repo is merged and `src/types/database.ts` is regenerated the
// types live here. database.ts is never edited by hand. Once the types exist,
// delete this file and call `.schema("deg360").rpc(...)` directly.
// Not wired yet: my-period-scores-data.ts still reads get_my_self_gap_weights
// (only peer and mentor, so the breakdown stays hidden) until REV24 lands.
import { z } from "zod";

import type { ServerClient } from "@/lib/auth/guard";

export type PeriodWeightRpcArgs = {
  /** The caller's own published period: every evaluation type's weight. */
  get_my_period_weights: { p_period_id: string };
  /** A mentor's published period where their team has results: every evaluation type's weight. */
  get_mentor_period_weights: { p_period_id: string };
};

type RpcResponse = { data: unknown; error: { message: string; code?: string } | null };

type UntypedRpc = {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse>;
};

/** Rows both functions return: `table(evaluation_type, weight)`. */
export const periodWeightRowsSchema = z.array(
  z.object({ evaluation_type: z.string(), weight: z.coerce.number() }),
);

/** Calls a deg360 weight function that is not in the generated types yet. */
export function callPeriodWeightRpc<F extends keyof PeriodWeightRpcArgs>(
  supabase: ServerClient,
  fn: F,
  args: PeriodWeightRpcArgs[F],
): PromiseLike<RpcResponse> {
  return (supabase.schema("deg360") as unknown as UntypedRpc).rpc(fn, args);
}

/** Maps the rows to the weights buildWeightBreakdown reads; null when the rows are malformed. */
export function toBreakdownWeights(data: unknown): { typeId: string; weight: number }[] | null {
  const parsed = periodWeightRowsSchema.safeParse(data ?? []);
  if (!parsed.success) return null;
  return parsed.data.map((row) => ({ typeId: row.evaluation_type, weight: row.weight }));
}
