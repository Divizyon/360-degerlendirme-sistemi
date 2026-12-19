"use client";

// Açık uçlu geri bildirimler, tür sekmeleriyle (prototip PAGES.mgeri / PAGES.geri; UI 13).
// "Tümü" türsüz yorumları da gösterir. Yorumlar anonimdir: yalnız metin ve tür gelir.
import { useState } from "react";
import { Info } from "lucide-react";
import { cn } from "cn";

import {
  COMMENT_KIND_LABELS,
  COMMENT_KIND_TAB_LABELS,
  countCommentKinds,
  filterByCommentKind,
  type CommentKindTab,
} from "@/lib/comment-kinds";

import type { FeedbackComment } from "./load-my-feedback";

const TABS: readonly CommentKindTab[] = ["all", "strength", "improvement"];

export function FeedbackComments({ comments }: { comments: readonly FeedbackComment[] }) {
  const [tab, setTab] = useState<CommentKindTab>("all");
  const counts = countCommentKinds(comments);
  const shown = filterByCommentKind(comments, tab);

  return (
    <section className="flex flex-col gap-4 lg:col-span-2" aria-labelledby="my-feedback-comments">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="my-feedback-comments" className="text-h3">
          Açık uçlu geri bildirimler
        </h2>
        <div
          className="inline-flex gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1"
          role="group"
          aria-label="Yorum türü"
        >
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "cursor-pointer rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                tab === key
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-rest)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {COMMENT_KIND_TAB_LABELS[key]} · {counts[key]}
            </button>
          ))}
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-[var(--radius-button)] bg-[color-mix(in_srgb,var(--status-info-fg)_10%,transparent)] px-3 py-2 text-xs font-semibold text-[var(--status-info-fg)]">
          <Info className="size-3.5" aria-hidden="true" />
          Yorumlar anonimdir · dönem yayımlanınca görünür
        </span>
      </div>
      {comments.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Bu dönemde yazılı yorum bulunmuyor.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Bu türde yorum yok.</p>
      ) : (
        // Prototype PAGES.mgeri: comment cards in two columns.
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((comment, index) => (
            <li
              key={`${comment.kind}-${index}`}
              className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-card)] border-l-4 border-l-[var(--accent-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
            >
              <p className="max-w-[65ch] text-base leading-relaxed">“{comment.text}”</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-fit rounded-[var(--radius-button)] bg-[color-mix(in_srgb,var(--status-info-fg)_12%,transparent)] px-2.5 py-1 text-xs font-semibold">
                  Üye · anonim
                </span>
                {comment.competencyName ? (
                  <span className="rounded-[var(--radius-button)] bg-[var(--accent-subtle)] px-2 py-0.5 text-xs font-semibold">
                    {comment.competencyName}
                  </span>
                ) : null}
                {comment.kind !== "unspecified" ? (
                  <span className="ml-auto text-xs text-[var(--text-secondary)]">
                    {COMMENT_KIND_LABELS[comment.kind]}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
