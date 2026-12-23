// Aynı yorum metni birden çok kez geldiyse tek kartta "×N" sayısıyla gösterilir (Efe, 23 Ara; saf, yalnız
// görünüm). Yalnız metin, tür ve yetkinlik birleştirilir; kimin yazdığı hiçbir yerde yoktur (anonimlik).
import type { FeedbackComment } from "./load-my-feedback";

export type GroupedComment = FeedbackComment & { count: number };

/** Same text, kind and competency → one card with a count; order of first appearance is kept. */
export function groupIdenticalComments(
  comments: readonly FeedbackComment[],
): GroupedComment[] {
  const groups = new Map<string, GroupedComment>();
  for (const comment of comments) {
    const key = JSON.stringify([
      comment.text.trim(),
      comment.kind,
      comment.competencyName ?? null,
    ]);
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { ...comment, text: comment.text.trim(), count: 1 });
  }
  return [...groups.values()];
}
