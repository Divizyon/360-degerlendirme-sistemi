// Dönem seviyeleri ve Sonuçlar sayfasında yalnızca program düzeyi seviye görme izni olan role görünen
// bağlantı (US 5.1.1 / T14). Efe, 21 Ara: "Program seviyesi belirleme" adıyla, sayfanın diğer ikincil
// butonları (Yazdır: outline, sm) gibi buton görünümünde.
// cacheComponents açıkken Suspense arkasında çalışır; izin yoksa hiçbir şey çizmez.
import Link from "next/link";
import { connection } from "next/server";

import { buttonVariants } from "@/components/ui/button";
import { checkPermission } from "@/lib/auth/guard";

type ProgramLevelNavLinkProps = {
  label?: string;
  /** Sonuçlar sayfasından açılınca seçili sprint/sekme adreste taşınır (geri bağlantısı için). */
  href?: string;
};

/** Seviye listesini düzenleyebilen (program ekibi) mi; hata olursa bağlantı gösterilmez. */
export async function canOpenProgramLevels(): Promise<boolean> {
  // İstek başına oturum kontrolü için build prerender'ını burada durdur.
  await connection();
  try {
    // Efe (21 Ara): sayfa artık programın seviye listesini düzenler; buton düzenleyebilene (program ekibi) görünür.
    return await checkPermission("iteration_levels", "update");
  } catch (error) {
    console.error("[ProgramLevelNavLink]", error);
    return false;
  }
}

export async function ProgramLevelNavLink({
  label = "Program seviyesi belirleme",
  href = "/program-seviyesi",
}: ProgramLevelNavLinkProps = {}) {
  if (!(await canOpenProgramLevels())) return null;

  return (
    <Link
      href={href}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      {label}
    </Link>
  );
}
