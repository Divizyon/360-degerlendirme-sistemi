// Türkçe 404 ekranı. Kökteki not-found hem hiçbir sayfaya uymayan adreslerde hem de
// bir sayfa notFound() çağırdığında gösterilir; kök layout'un (üst bant) içinde çizilir.
// Next.js bu dosyayı her sayfayla birlikte gönderir, bu yüzden Server Component kalır.
import type { Metadata } from "next";
import Link from "next/link";
import { FileQuestionMark } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = {
  title: "Sayfa bulunamadı | 360° Değerlendirme",
};

export default function NotFound() {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-semibold text-[var(--text-primary)]">
        Sayfa bulunamadı
      </h1>
      <EmptyState
        icon={<FileQuestionMark />}
        title="Bu adreste bir sayfa yok"
        description="Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir."
        action={
          <Link href="/" className={buttonVariants()}>
            Ana sayfaya dön
          </Link>
        }
      />
    </main>
  );
}
