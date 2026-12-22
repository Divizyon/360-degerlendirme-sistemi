// The question bank has two tabs: sprint (360) questions and inventory questions. Pure rules.

/** Tab of the question bank page, from the address (`?bolum=envanter`). */
export type BankSection = "normal" | "inventory";

export const BANK_PATH = "/soru-havuzu";
export const BANK_SECTION_PARAM = "bolum";
const INVENTORY_SECTION_VALUE = "envanter";

/** Address of the inventory tab; the iteration picker adds `&iterasyon=<id>` to it. */
export const BANK_INVENTORY_PATH = `${BANK_PATH}?${BANK_SECTION_PARAM}=${INVENTORY_SECTION_VALUE}`;

/** "Yeni soru" of the inventory tab; the iteration picker adds `?iterasyon=<id>`. */
export const BANK_INVENTORY_NEW_PATH = `${BANK_PATH}/envanter/yeni`;

/** "Toplu soru yükle" of the inventory tab; the iteration picker adds `?iterasyon=<id>`. */
export const BANK_INVENTORY_IMPORT_PATH = `${BANK_PATH}/envanter/yukle`;

export const BANK_SECTION_LABELS: Record<BankSection, string> = {
  normal: "Değerlendirme soruları",
  inventory: "Envanter soruları",
};

/** `?bolum=envanter` opens the inventory tab; anything else is the sprint questions tab. */
export function readBankSection(params: Record<string, string | string[] | undefined>): BankSection {
  const raw = params[BANK_SECTION_PARAM];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === INVENTORY_SECTION_VALUE ? "inventory" : "normal";
}

export function bankSectionHref(section: BankSection): string {
  return section === "inventory" ? BANK_INVENTORY_PATH : BANK_PATH;
}
