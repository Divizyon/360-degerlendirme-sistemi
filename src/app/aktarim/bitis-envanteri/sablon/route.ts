// Bitiş envanteri şablonunu indirir. Sütunlar bitiş envanteri döneminin
// maddelerinden üretildiği için dosya sunucuda, istek anında hazırlanır.
import { connection } from "next/server";

import { loadInventoryItems } from "@/features/baseline-inventory-import/load-context";
import { INVENTORY_CONFIG } from "@/features/baseline-inventory-import/schemas";
import { buildInventoryTemplateCsv, inventoryTemplateFileName } from "@/features/baseline-inventory-import/template";
import { requireRole } from "@/lib/auth/guard";

export async function GET() {
  // Oturuma bağlı; derleme sırasında önceden üretilmesin.
  await connection();
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return new Response(auth.message, { status: 403 });

  try {
    const items = await loadInventoryItems(auth.supabase, "end_inventory");
    if (items.length === 0) {
      return new Response(INVENTORY_CONFIG.end_inventory.noTemplateItemsMessage, { status: 404 });
    }

    return new Response(buildInventoryTemplateCsv(items), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${inventoryTemplateFileName("end_inventory")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[end inventory template]", error);
    return new Response("Şablon hazırlanırken beklenmeyen bir hata oluştu.", { status: 500 });
  }
}
