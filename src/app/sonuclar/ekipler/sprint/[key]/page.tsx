import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { legacySprintDetailRedirect } from "@/features/sprint-detail/routes";

export const metadata: Metadata = {
  title: "Sprint sonuçları",
};

type PageProps = {
  params: Promise<{ key: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Eski sprint detayı adresi: /sonuclar/ekipler/sprint/<sprintId>. Sprint detayı yerini ekip detayına bıraktı
 * (/sonuclar/ekipler/sprint/<sprintId>/ekip/<teamId>); eski bağlantılar sonuçlar sayfasına, o sprint seçili olarak
 * yönlenir (?sprint=, varsa ?iterasyon=). Örnek veri adresi ("ornek-…") ya da sayısal olmayan anahtar 404'tür.
 */
export default function LegacySprintDetailPage({ params, searchParams }: PageProps) {
  return (
    // Adres her istekte okunur; cacheComponents açıkken Suspense arkasında okunur.
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yönlendiriliyor…
        </p>
      }
    >
      <LegacySprintDetailRedirect params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LegacySprintDetailRedirect({ params, searchParams }: PageProps): Promise<never> {
  const [{ key }, query] = await Promise.all([params, searchParams]);
  const href = legacySprintDetailRedirect(key, query);
  if (href === null) notFound();
  return redirect(href);
}
