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
  /** Sprint sonuçlarından açılınca seçili sprint/sekme adreste taşınır (geri bağlantısı için). */
  href?: string;
};

export async function ProgramLevelNavLink({
  label = "Program seviyesi belirleme",
  href = "/program-seviyesi",
}: ProgramLevelNavLinkProps = {}) {
  // İstek başına oturum kontrolü için build prerender'ını burada durdur.
  await connection();

  let allowed = false;
  try {
    // Efe (21 Ara): sayfa artık programın seviye listesini düzenler; buton düzenleyebilene (program ekibi) görünür.
    allowed = await checkPermission("iteration_levels", "update");
  } catch (error) {
    console.error("[ProgramLevelNavLink]", error);
    return null;
  }

  if (!allowed) return null;

  return (
    <Link
      href={href}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      {label}
    </Link>
  );
}
