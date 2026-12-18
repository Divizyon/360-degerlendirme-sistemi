"use client";

// Ayarlar sayfası (plan §1.2): bildirim türü başına aç/kapa. Karar #83: karanlık mod yok (S3),
// bildirim yalnız uygulama içi (S4, e-posta seçeneği yok). Dil/biçim v1'de yok.
import { Info, Save } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/features/ui-kit/page-header";
import { SectionCard } from "@/features/ui-kit/section-card";
import { cn } from "@/lib/utils";

import { savePreferencesAction } from "./actions";
import { NOTIFICATION_MESSAGES as M, PREFERENCE_FIELDS, type NotificationPreferences, type PreferenceKey } from "./notifications";

type Feedback = { kind: "success" | "error"; message: string } | null;

function Switch({
  id,
  checked,
  onChange,
  labelledBy,
  describedBy,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy: string;
  describedBy: string;
  disabled?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] disabled:cursor-not-allowed disabled:opacity-60",
        checked ? "bg-[var(--accent-default)]" : "bg-[var(--border-default)]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block size-5 rounded-full bg-[var(--bg-surface)] shadow-sm transition-transform",
          checked ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function isSame(a: NotificationPreferences, b: NotificationPreferences): boolean {
  return PREFERENCE_FIELDS.every((field) => a[field.key] === b[field.key]);
}

export function SettingsView({ initial }: { initial: NotificationPreferences }) {
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();
  const dirty = !isSame(values, saved);

  function toggle(key: PreferenceKey, next: boolean) {
    setFeedback(null);
    setValues((current) => ({ ...current, [key]: next }));
  }

  function handleSave() {
    setFeedback(null);
    startTransition(async () => {
      const result = await savePreferencesAction(values);
      if (!result.ok) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }
      setSaved(result.data);
      setValues(result.data);
      setFeedback({ kind: "success", message: M.preferencesSaved });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Ayarlar" description="Hangi bildirimleri almak istediğini seç. Ayarlar yalnız senin hesabın için geçerlidir." />

      <SectionCard
        as="h2"
        title="Bildirim tercihleri"
        description="Bildirimler yalnız uygulama içinde (zil ve Bildirimler sayfası) gösterilir; e-posta gönderilmez."
      >
        <ul className="flex flex-col divide-y divide-[var(--border-default)]">
          {PREFERENCE_FIELDS.map((field) => {
            const id = `pref-${field.key}`;
            return (
              <li key={field.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p id={`${id}-label`} className="text-sm font-semibold text-[var(--text-primary)]">
                    {field.label}
                  </p>
                  <p id={`${id}-desc`} className="text-sm text-[var(--text-secondary)]">
                    {field.description}
                  </p>
                </div>
                <Switch
                  id={id}
                  checked={values[field.key]}
                  onChange={(next) => toggle(field.key, next)}
                  labelledBy={`${id}-label`}
                  describedBy={`${id}-desc`}
                  disabled={isPending}
                />
              </li>
            );
          })}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--border-default)] pt-4">
          <Button type="button" onClick={handleSave} disabled={isPending || !dirty}>
            <Save aria-hidden="true" className="size-4" />
            {isPending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
          {feedback && <StatusMessage variant={feedback.kind}>{feedback.message}</StatusMessage>}
        </div>
      </SectionCard>

      <p className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Kapattığın türde yeni bildirim oluşturulmaz; daha önce gelenler Bildirimler sayfasında kalır.
      </p>
    </div>
  );
}
