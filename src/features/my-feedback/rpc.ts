// TODO: divizyon-veri US 6.2.1 PR'ı birleşip `npm run db:types` ile `src/types/database.ts`
// yeniden üretildiğinde, bu yerel dar RPC sarmalayıcısı kaldırılıp doğrudan tipli
// `supabase.schema("deg360").rpc(...)` çağrılarına geçilecek.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

export type MyFeedbackPeriodRpcRow = {
  period_id: string;
  rater_type: string;
};

export type MyFeedbackSummaryRpcRow = {
  rater_type: string;
  has_feedback: boolean;
};

export type MyFeedbackScoreRpcRow = {
  competency_id: string | null;
  avg_score: number | string | null;
};

export type MyFeedbackCommentRpcRow = {
  text_answer: string;
};

type MyFeedbackRpcSignatures = {
  get_my_feedback_periods: {
    args: undefined;
    returns: MyFeedbackPeriodRpcRow[];
  };
  get_my_feedback_summary: {
    args: { p_period_id: string };
    returns: MyFeedbackSummaryRpcRow[];
  };
  get_my_feedback_scores: {
    args: { p_period_id: string };
    returns: MyFeedbackScoreRpcRow[];
  };
  get_my_feedback_comments: {
    args: { p_period_id: string };
    returns: MyFeedbackCommentRpcRow[];
  };
};

type RpcName = keyof MyFeedbackRpcSignatures;

type RpcResponse = {
  data: unknown;
  error: { message: string; code?: string } | null;
};

type RawSchemaRpcClient = {
  rpc(fn: string, args?: Record<string, unknown>): Promise<RpcResponse>;
};

export class MyFeedbackDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "MyFeedbackDatabaseError";
    this.code = error.code;
  }
}

export async function callMyFeedbackRpc<TName extends RpcName>(
  supabase: ServerClient,
  fn: TName,
  ...[args]: MyFeedbackRpcSignatures[TName]["args"] extends undefined
    ? []
    : [args: MyFeedbackRpcSignatures[TName]["args"]]
): Promise<unknown> {
  const deg360 = supabase.schema("deg360") as unknown as RawSchemaRpcClient;
  const { data, error } = args === undefined ? await deg360.rpc(fn) : await deg360.rpc(fn, args);
  if (error) throw new MyFeedbackDatabaseError(error);
  return data;
}
