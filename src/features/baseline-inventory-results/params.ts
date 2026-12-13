import { z } from "zod";

/** URL parameter for the selected participant. The URL is visible, so the name is Turkish. */
export const PARTICIPANT_PARAM = "katilimci";

/** Address of the baseline inventory results page. */
export const INVENTORY_RESULTS_PATH = "/sonuclar/baslangic-envanteri";

type SearchParams = Record<string, string | string[] | undefined>;

/** The selected participant id, or null when it is missing, repeated or not an id. */
export function parseParticipantParam(params: SearchParams): string | null {
  const parsed = z.guid().safeParse(params[PARTICIPANT_PARAM]);
  return parsed.success ? parsed.data : null;
}
