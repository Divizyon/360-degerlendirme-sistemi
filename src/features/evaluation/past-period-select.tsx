"use client";

// Çok dönem varken açılır seçim. Düz GET formu: JS olmadan "Göster" ile, JS ile seçince hemen gönderilir.
// URL ?donem= ile değiştiği için geri/ileri ve paylaşılan bağlantı çalışır.
import { cn } from "cn";

import { PAST_PERIOD_PARAM, PAST_PERIODS_ANCHOR } from "./past-periods";

export function PastPeriodSelect({
  options,
  selectedId,
}: {
  options: readonly { id: string; label: string }[];
  selectedId: string;
}) {
  return (
    <form method="get" action={`/degerlendirmelerim#${PAST_PERIODS_ANCHOR}`} className="flex flex-wrap items-center gap-2">
      <label htmlFor="past-period-select" className="text-sm font-semibold text-[var(--text-secondary)]">
        Dönem
      </label>
      <select
        key={selectedId}
        id="past-period-select"
        name={PAST_PERIOD_PARAM}
        defaultValue={selectedId}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className={cn(
          "min-h-10 min-w-56 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
        )}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <noscript>
        <button
          type="submit"
          className="min-h-10 rounded-[var(--radius-button)] border border-[var(--border-default)] px-3 text-sm font-semibold"
        >
          Göster
        </button>
      </noscript>
    </form>
  );
}
