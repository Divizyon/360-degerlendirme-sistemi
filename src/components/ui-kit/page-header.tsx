import type * as React from "react";
import { cn } from "cn";

type PageHeaderProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons or selectors on the right (prototype `.ph .act`). */
  actions?: React.ReactNode;
  /** Id for `aria-labelledby` on the page section. */
  titleId?: string;
  className?: string;
};

/**
 * Page title row (prototype `.ph`): h1 + short description, actions on the right.
 * Efe (23 Ara): with the side menu the h1 is placed in the top band (layout.tsx); with neither a
 * description nor actions only the h1 is rendered, so no empty row is left above the content.
 * Without a description the actions (e.g. the Dönem/Sprint selects) start at the content's left
 * edge once the title is in the band (no empty title box before them), and stay right on phones.
 */
export function PageHeader({ title, description, actions, titleId, className }: PageHeaderProps) {
  if (!description && !actions) {
    return (
      <h1 id={titleId} className={className}>
        {title}
      </h1>
    );
  }
  if (!description) {
    return (
      <div className={cn("flex flex-wrap items-end gap-4", className)}>
        <h1 id={titleId}>{title}</h1>
        {/* min-w-0 + max-w-full: a long choice in a select (e.g. a period name) shrinks instead of widening the page. */}
        <div className="ml-auto flex max-w-full min-w-0 flex-wrap items-end gap-2.5 group-has-[[data-app-nav=sidebar]]/shell:sm:ml-0">
          {actions}
        </div>
      </div>
    );
  }
  return (
    <div className={cn("flex flex-wrap items-end gap-4", className)}>
      <div className="min-w-0">
        <h1 id={titleId}>{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-[680px] text-[var(--text-secondary)]">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="ml-auto flex max-w-full min-w-0 flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </div>
  );
}
