import type { NextRequest } from "next/server";

import { inventoryTemplateResponse } from "@/features/baseline-inventory-import/template-response";

export function GET(request: NextRequest) {
  return inventoryTemplateResponse(request, "baseline_inventory");
}
