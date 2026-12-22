"use client";

// Katılımcı Sonuçlarım yorumları, tür sekmeleriyle (prototip PAGES.ksonuc "Yorumlar"; UI 13).
// Kaynak ve kimlik maskesi sunucuda yapılır (load-my-results.ts); burada yalnız süzme var.
import { useState } from "react";
import { cn } from "cn";

import {
  COMMENT_KIND_LABELS,
  COMMENT_KIND_TAB_LABELS,
  countCommentKinds,
  filterByCommentKind,
  type CommentKind,
  type CommentKindTab,
} from "@/lib/comment-kinds";

export type MyCommentItem = {
  key: string;
  text: string;
  kind: CommentKind;
  /** "Akran · anonim", "Mentor · Ad Soyad"… (commentSource). */
  source: string;
  competencyName: string;
  borderColor: string;
};

const TABS: readonly CommentKindTab[] = ["all", "strength", "improvement"];

export function MyCommentTabs({ items }: { items: readonly MyCommentItem[] }) {
  const [tab, setTab] = useState<CommentKindTab>("all");
  const counts = countCommentKinds(items);
  const shown = filterByCommentKind(items, tab);

  return (
    <>
      <div
        className="inline-flex w-fit gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1"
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
      {shown.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Bu türde yorum yok.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((item) => (
            <li
              key={item.key}
              className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-default)] border-l-4 bg-[var(--bg-card)] p-4"
              style={{ borderLeftColor: item.borderColor }}
            >
              <p className="text-base text-[var(--text-primary)]">“{item.text}”</p>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2 py-0.5 font-semibold">
                  {item.source}
                </span>
                <span className="rounded-[var(--radius-button)] bg-[var(--accent-subtle)] px-2 py-0.5 font-semibold">
                  {item.competencyName}
                </span>
                {item.kind !== "unspecified" ? (
                  <span className="ml-auto text-[var(--text-secondary)]">{COMMENT_KIND_LABELS[item.kind]}</span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
