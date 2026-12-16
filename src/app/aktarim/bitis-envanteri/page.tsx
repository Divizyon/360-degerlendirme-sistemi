import type { Metadata } from "next";

import { InventoryImportPage } from "@/features/baseline-inventory-import/import-page";
import { INVENTORY_CONFIG } from "@/features/baseline-inventory-import/schemas";

export const metadata: Metadata = {
  title: INVENTORY_CONFIG.end_inventory.title,
};

export default function EndInventoryImportPage({ searchParams }: PageProps<"/aktarim/bitis-envanteri">) {
  return <InventoryImportPage kind="end_inventory" searchParams={searchParams} />;
}
