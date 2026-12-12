// US 2.1.1 AC1 / T2.1.1-2: envanter şablonunu indirir. Sütunlar onaylı madde
// listesinden üretildiği için dosya sunucuda, istek anında hazırlanır.
import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";
import { loadInventoryItems } from "@/features/baseline-inventory-import/load-context";
import { INVENTORY_CONFIG } from "@/features/baseline-inventory-import/schemas";
import {
  BASELINE_INVENTORY_TEMPLATE_FILE_NAME,
  buildInventoryTemplateCsv,
} from "@/features/baseline-inventory-import/template";

export async function GET() {
  // Oturuma bağlı; derleme sırasında önceden üretilmesin.
  await connection();
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return new Response(auth.message, { status: 403 });

  try {
    const items = await loadInventoryItems(auth.supabase);
    if (items.length === 0) {
      return new Response(INVENTORY_CONFIG.baseline_inventory.noTemplateItemsMessage, { status: 404 });
    }

    return new Response(buildInventoryTemplateCsv(items), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${BASELINE_INVENTORY_TEMPLATE_FILE_NAME}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[baseline inventory template]", error);
    return new Response("Şablon hazırlanırken beklenmeyen bir hata oluştu.", { status: 500 });
  }
}
