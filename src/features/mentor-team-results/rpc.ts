// TODO: divizyon-veri US 6.1.1 PR'ı birleşip `npm run db:types` ile `src/types/database.ts`
// yeniden üretildiğinde, bu yerel dar RPC sarmalayıcısı kaldırılıp doğrudan tipli
// `supabase.schema("deg360").rpc(...)` çağrılarına geçilecek.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

export type MentorTeamPeriodRpcRow = {
  period_id: string;
  sprint_id: number | string | null;
  team_id: number | string | null;
  published_at: string | null;
};

export type MentorTeamScoreRpcRow = {
  competency_id: string | null;
  rater_type: string | null;
  score: number | string | null;
  participant_count: number | string;
};

type MentorTeamRpcSignatures = {
  get_mentor_team_periods: {
    args: undefined;
    returns: MentorTeamPeriodRpcRow[];
  };
  get_mentor_team_scores: {
    args: { p_period_id: string };
    returns: MentorTeamScoreRpcRow[];
  };
};

type RpcName = keyof MentorTeamRpcSignatures;

type RpcResponse = {
  data: unknown;
  error: { message: string; code?: string } | null;
};

type RawSchemaRpcClient = {
  rpc(fn: string, args?: Record<string, unknown>): Promise<RpcResponse>;
};

export class MentorTeamDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "MentorTeamDatabaseError";
    this.code = error.code;
  }
}

export async function callMentorTeamRpc<TName extends RpcName>(
  supabase: ServerClient,
  fn: TName,
  ...[args]: MentorTeamRpcSignatures[TName]["args"] extends undefined
    ? []
    : [args: MentorTeamRpcSignatures[TName]["args"]]
): Promise<unknown> {
  const deg360 = supabase.schema("deg360") as unknown as RawSchemaRpcClient;
  const { data, error } = args === undefined ? await deg360.rpc(fn) : await deg360.rpc(fn, args);
  if (error) throw new MentorTeamDatabaseError(error);
  return data;
}
