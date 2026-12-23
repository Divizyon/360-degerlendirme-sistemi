"use client";

// Ortak dönem seçici (açılır seçim). Sekme ya da yan yana kart yerine her ekranda bu kullanılır:
// dönem adı + alt satır (durum ya da tarih), en yeni üstte (sırayı çağıran verir), seçim URL'de.
// Her seçeneğin kendi bağlantısı var; seçince oraya gidilir, böylece geri/ileri ve paylaşılan bağlantı çalışır.
// JS yoksa (noscript) aynı bağlantılar düz liste olarak görünür.
import { Select } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { cn } from "cn";

/** Uygulama yönlendiricisi yoksa (ör. sunucu render testi) null; seçimde tam sayfa geçişe düşülür. */
function useOptionalRouter() {
  try {
    return useRouter();
  } catch {
    return null;
  }
}

export type PeriodSelectOption = {
  id: string;
  label: string;
  /** Alt satır: durum ("Yayımlandı", "Kapandı") ya da tarih. */
  description?: string | null;
  href: string;
  /** Seçilemeyen seçenek (ör. karşılaştırmada sıraya uymayan dönem). */
  disabled?: boolean;
};

export function PeriodSelect({
  label,
  options,
  selectedId,
  hideLabel = false,
  disabled = false,
  onSelect,
  className,
}: {
  /** Görünen ya da ekran okuyucu etiketi, ör. "Dönem". */
  label: string;
  options: readonly PeriodSelectOption[];
  selectedId: string | null;
  hideLabel?: boolean;
  disabled?: boolean;
  /** Verilirse seçimde gezinme yerine çağrılır (ör. kaydedilmemiş değişiklik varken önce sormak için). */
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const router = useOptionalRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const labelId = useId();
  const selected = options.find((option) => option.id === selectedId) ?? null;

  return (
    // min-w-0 + max-w-full: a long period name is truncated in the trigger instead of widening the page.
    <div className={cn("flex max-w-full min-w-0 flex-wrap items-center gap-2", className)}>
      <span id={labelId} className={hideLabel ? "sr-only" : "text-sm font-semibold text-[var(--text-secondary)]"}>
        {label}
      </span>
      <Select.Root
        disabled={disabled}
        value={selectedId}
        items={options.map((option) => ({ value: option.id, label: option.label }))}
        onValueChange={(value) => {
          const next = options.find((option) => option.id === value);
          if (!next || next.id === selectedId) return;
          if (onSelect) {
            onSelect(next.id);
            return;
          }
          // "?donem=…" gibi sorgu-yalnız bağlantı geçerli sayfaya göre çözülür.
          const href = next.href.startsWith("?") ? `${pathname ?? ""}${next.href}` : next.href;
          if (!router) {
            window.location.assign(href);
            return;
          }
          startTransition(() => router.push(href, { scroll: false }));
        }}
      >
        <Select.Trigger
          aria-labelledby={labelId}
          aria-busy={pending || undefined}
          className={cn(
            "inline-flex min-h-11 max-w-full min-w-56 cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-sm shadow-[var(--shadow-rest)] transition-colors",
            "hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
            pending && "opacity-70",
          )}
        >
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-semibold text-[var(--text-primary)]">{selected?.label ?? "Dönem seç"}</span>
            {selected?.description ? (
              <small className="truncate text-xs text-[var(--text-secondary)]">{selected.description}</small>
            ) : null}
          </span>
          <Select.Icon className="shrink-0 text-[var(--text-secondary)]">
            <ChevronsUpDown className="size-4" aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50 outline-none">
            <Select.Popup className="max-h-[min(24rem,var(--available-height))] min-w-[var(--anchor-width)] overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 text-[var(--text-primary)] shadow-xl">
              <Select.List>
                {options.map((option) => (
                  <Select.Item
                    key={option.id}
                    value={option.id}
                    disabled={option.disabled}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-[var(--radius-field)] px-2.5 py-2 text-sm outline-none select-none",
                      "data-[highlighted]:bg-[var(--accent-subtle)] data-[selected]:font-semibold",
                      "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
                    )}
                  >
                    <Select.ItemIndicator className="mt-0.5 size-4 shrink-0 text-[var(--accent-default)]" keepMounted={false}>
                      <Check className="size-4" aria-hidden="true" />
                    </Select.ItemIndicator>
                    <span className={cn("flex flex-col leading-tight", option.id !== selectedId && "pl-6")}>
                      <Select.ItemText>{option.label}</Select.ItemText>
                      {option.description ? (
                        <small className="text-xs font-normal text-[var(--text-secondary)]">{option.description}</small>
                      ) : null}
                    </span>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      <noscript>
        <ul className="flex flex-col gap-1 text-sm">
          {options.map((option) => (
            <li key={option.id}>
              {option.disabled ? (
                <span aria-disabled="true" className="text-[var(--text-secondary)]">
                  {option.label}
                </span>
              ) : (
                <a href={option.href} aria-current={option.id === selectedId ? "page" : undefined} className="underline">
                  {option.label}
                  {option.description ? ` · ${option.description}` : ""}
                </a>
              )}
            </li>
          ))}
        </ul>
      </noscript>
    </div>
  );
}
