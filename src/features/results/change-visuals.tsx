// Dönem arası değişim görünümleri (prototip PAGES.kkars / gelisim): özet KPI'ları ve fark çubukları.
// Ortak görseller src/components/ui-kit'tedir; burada yalnız sonuç verisine bağlama var.
import { Sprout, Target, TrendingUp } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangeBars as ChangeBarRows, Delta } from "@/components/ui-kit/change-bars";
import { KpiCard } from "@/components/ui-kit/kpi-card";

import { summarizeChanges, type ChangeItem } from "./change-summary";

/** En çok gelişen, en yavaş ilerleyen ve ortalama değişim; fark yoksa çizilmez. */
export function ChangeKpis({ items }: { items: readonly ChangeItem[] }) {
  const summary = summarizeChanges(items);
  if (summary.best === null || summary.worst === null || summary.average === null) return null;
  return (
    <section className="grid gap-5 md:grid-cols-3" aria-label="Değişim özeti">
      <KpiCard
        icon={<TrendingUp />}
        tone="success"
        label="En çok gelişen"
        value={summary.best.label}
        hint={<Delta value={summary.best.difference ?? 0} />}
      />
      <KpiCard
        icon={<Sprout />}
        tone="accent"
        label="En yavaş ilerleyen"
        value={summary.worst.label}
        hint={<Delta value={summary.worst.difference ?? 0} />}
      />
      <KpiCard
        icon={<Target />}
        tone="info"
        label="Ortalama değişim"
        value={<Delta value={summary.average} className="text-2xl" />}
        hint="Karşılaştırılan yetkinlikler"
      />
    </section>
  );
}

/** Fark çubukları kartı; farkı olan öğe yoksa çizilmez. */
export function ChangeBars({ title, description, items }: { title: string; description?: string; items: readonly ChangeItem[] }) {
  const { ranked } = summarizeChanges(items);
  if (ranked.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
        {description ? <p className="text-sm text-[var(--text-secondary)]">{description}</p> : null}
      </CardHeader>
      <CardContent>
        <ChangeBarRows items={ranked} full={1.3} />
      </CardContent>
    </Card>
  );
}
