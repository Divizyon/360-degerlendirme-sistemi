// Bitiş envanterini dolduran üyeler (saf). "Dolduran" = bitiş envanteri sonucu olan üye
// (durumu no_end olmayan); bekleyenler bitiş sonucu henüz olmayanlardır.
import type { MemberProgress, TeamProgress } from "./inventory-progress";

export type EndInventorySummary = { filled: number; total: number; waiting: MemberProgress[] };

export function endInventorySummary(progress: TeamProgress): EndInventorySummary {
  const waiting = progress.members.filter((member) => member.status === "no_end");
  return { filled: progress.members.length - waiting.length, total: progress.members.length, waiting };
}
