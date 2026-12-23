// The question bank's "Değerlendirme soruları | Envanter soruları" choice. Efe (23 Ara): a drop-down menu
// ("Soru türü"), the same component and look as the sprint page's filters (FilterSelect, the inventory
// choice highlighted). Each choice is a link to its own address, so the section stays in the address
// and the inventory pages (/soru-havuzu/envanter/...) keep working; choosing goes there with the router.
import { FilterSelect } from "@/components/ui-kit/filter-select";

import { BANK_SECTION_LABELS, type BankSection, bankSectionHref } from "./bank-sections";

const SECTIONS: readonly BankSection[] = ["normal", "inventory"];

export function BankSectionTabs({ current }: { current: BankSection }) {
  return (
    <FilterSelect
      label="Soru türü"
      navigation="page"
      selectedValue={current}
      options={SECTIONS.map((key) => ({ value: key, label: BANK_SECTION_LABELS[key], href: bankSectionHref(key) }))}
    />
  );
}
