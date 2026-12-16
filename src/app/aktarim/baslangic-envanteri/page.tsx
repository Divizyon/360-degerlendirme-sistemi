import type { Metadata } from "next";

import { InventoryImportPage } from "@/features/baseline-inventory-import/import-page";
import { INVENTORY_CONFIG } from "@/features/baseline-inventory-import/schemas";

export const metadata: Metadata = {
  title: INVENTORY_CONFIG.baseline_inventory.title,
};

export default function BaselineInventoryImportPage({ searchParams }: PageProps<"/aktarim/baslangic-envanteri">) {
  return <InventoryImportPage kind="baseline_inventory" searchParams={searchParams} />;
}
