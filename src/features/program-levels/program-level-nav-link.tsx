// Dönem seviyeleri sayfasında yalnızca program düzeyi seviye görme izni olan role görünen bağlantı (US 5.1.1 / T14).
// cacheComponents açıkken Suspense arkasında çalışır; izin yoksa hiçbir şey çizmez.
import Link from "next/link";
import { connection } from "next/server";

import { checkPermission } from "@/lib/auth/guard";

type ProgramLevelNavLinkProps = {
  label?: string;
};

export async function ProgramLevelNavLink({
  label = "Program geneli seviyeler",
}: ProgramLevelNavLinkProps = {}) {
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
      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
    >
      {label}
    </Link>
  );
}
