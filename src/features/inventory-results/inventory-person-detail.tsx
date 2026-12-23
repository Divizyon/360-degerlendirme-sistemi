// Sonuçlar → "Envanter sonuçları" → kişi ayrıntısı (?gorunum=envanter&katilimci=<id>). Eski
// /sonuclar/baslangic-envanteri sayfasının içeriği buraya taşındı (Efe, 22 Aralık 2026): iterasyon/squad/katılımcı
// filtresi, gönderim özeti, başlangıç/bitiş profili (radar, başlangıç → bitiş, bölüm kartları) ve ham cevaplar
// (bölüm/durum filtresi). Kural ve veri katmanı aynı (features/baseline-inventory-results; program ekibi:
// participant_results:read + responses:read).
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type * as React from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { getInventoryResultsPage } from "@/features/baseline-inventory-results/data";
import { InventoryResultsView as InventoryPersonView } from "@/features/baseline-inventory-results/inventory-results-view";
import { parseAnswerFilter, parseInventoryQuery } from "@/features/baseline-inventory-results/params";

import { inventoryScopeHref, resultsModeLabel } from "./results-mode";

type SearchParams = Record<string, string | string[] | undefined>;

export async function InventoryPersonDetail({
  params,
  selectors,
  backHref: backHrefProp,
}: {
  params: SearchParams;
  /** Dönem → Sprint → Ekip seçicileri (ResultsScopeSelectors); başlık satırının sağında durur. */
  selectors?: React.ReactNode;
  /** "Envanter sonuçlarına dön": seçili dönem, sprint ve ekip korunur. */
  backHref?: string;
}) {
  const query = parseInventoryQuery(params);
  const result = await getInventoryResultsPage(query);
  const backIteration = result.ok ? result.data.query.iterationId : query.iterationId;
  const backHref = backHrefProp ?? inventoryScopeHref({ iterationId: backIteration });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={resultsModeLabel("envanter")}
        actions={
          <>
            <Link
              href={backHref}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Envanter sonuçlarına dön
            </Link>
            {selectors}
          </>
        }
      />
      {result.ok ? (
        <InventoryPersonView page={result.data} answerFilter={parseAnswerFilter(params)} />
      ) : (
        <Card>
          <CardContent>
            <StatusMessage variant="error">{result.message}</StatusMessage>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
