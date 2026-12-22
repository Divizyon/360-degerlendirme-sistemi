// Eski "Başlangıç envanteri sonuçları" adresi (Efe, 22 Aralık 2026). İçerik Sonuçlar sayfasının "Envanter sonuçları"
// görünümüne taşındı: /sonuclar/ekipler?gorunum=envanter. Eski bağlantılar çalışsın diye parametreler korunarak
// oraya yönlendirilir (legacyInventoryRedirect).
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { legacyInventoryRedirect } from "@/features/inventory-results/results-mode";

export default function BaselineInventoryResultsRedirect({
  searchParams,
}: PageProps<"/sonuclar/baslangic-envanteri">) {
  // cacheComponents: URL parametreleri istek anında okunur, bu yüzden Suspense arkasında.
  return (
    <Suspense fallback={null}>
      <RedirectToResults searchParams={searchParams} />
    </Suspense>
  );
}

async function RedirectToResults({
  searchParams,
}: {
  searchParams: PageProps<"/sonuclar/baslangic-envanteri">["searchParams"];
}): Promise<never> {
  redirect(legacyInventoryRedirect(await searchParams));
}
