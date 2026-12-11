// Üst menüde yalnızca program düzeyi seviye görme izni olan role görünen bağlantı (US 5.1.1).
// cacheComponents açıkken layout içinde Suspense arkasında çalışır; izin yoksa hiçbir şey çizmez.
import Link from "next/link";
import { connection } from "next/server";

import { checkPermission } from "@/lib/auth/guard";

export async function ProgramLevelNavLink() {
  // İstek başına oturum kontrolü için build prerender'ını burada durdur.
  await connection();

  let allowed = false;
  try {
    allowed = await checkPermission("program_levels", "read");
  } catch (error) {
    console.error("[ProgramLevelNavLink]", error);
    return null;
  }

  if (!allowed) return null;

  return (
    <Link
      href="/program-seviyesi"
      className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-foreground"
    >
      Program seviyesi
    </Link>
  );
}
