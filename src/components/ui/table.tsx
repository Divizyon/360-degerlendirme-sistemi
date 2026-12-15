import * as React from "react";
import { cn } from "cn";

/**
 * Below 640px the table scrolls sideways and the first column stays in place
 * (design-rules §5). The cell needs an opaque background, otherwise the
 * scrolled cells show through; TableRow sets --table-row-bg for it.
 * A row that starts under a rowSpan cell must opt out with
 * `max-sm:first:static`, because its first cell is not in the first column.
 */
const STICKY_FIRST_COLUMN =
  "max-sm:first:sticky max-sm:first:left-0 max-sm:first:z-[1] max-sm:first:bg-[var(--table-row-bg)] max-sm:first:transition-colors";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table
        data-slot="table"
        className={cn("w-full caption-bottom border-collapse text-base tabular-nums", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "bg-[var(--bg-muted)] text-[var(--text-primary)] [&_tr]:[--table-row-bg:var(--bg-muted)]",
        className,
      )}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-b-0", className)}
      {...props}
    />
  );
}

function TableRow({
  className,
  selected = false,
  ...props
}: React.ComponentProps<"tr"> & { selected?: boolean }) {
  return (
    <tr
      data-slot="table-row"
      data-selected={selected || undefined}
      className={cn(
        "h-[52px] border-b border-[var(--border-default)] transition-colors",
        "hover:bg-[var(--accent-subtle)]",
        "[--table-row-bg:var(--bg-page)] in-data-[slot=card]:[--table-row-bg:var(--bg-surface)]",
        "hover:[--table-row-bg:var(--accent-subtle)] data-selected:[--table-row-bg:var(--accent-subtle)]",
        selected &&
          "bg-[var(--accent-subtle)] shadow-[inset_3px_0_0_var(--accent-default)] max-sm:*:first:shadow-[inset_3px_0_0_var(--accent-default)]",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({
  className,
  numeric = false,
  ...props
}: React.ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-[52px] px-4 align-middle text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap",
        STICKY_FIRST_COLUMN,
        numeric ? "text-right tabular-nums" : "text-left",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({
  className,
  numeric = false,
  ...props
}: React.ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-4 py-3 align-middle text-base text-[var(--text-primary)]",
        STICKY_FIRST_COLUMN,
        numeric ? "text-right tabular-nums" : "text-left",
        className,
      )}
      {...props}
    />
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-3 text-sm text-[var(--text-secondary)]", className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
};
