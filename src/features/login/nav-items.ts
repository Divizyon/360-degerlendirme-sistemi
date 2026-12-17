import type { Role } from "@/lib/auth/roles";

export type NavItem = {
  href: string;
  label: string;
};

const NAV_ITEMS_BY_ROLE: Record<Role, readonly NavItem[]> = {
  program_ekibi: [
    { href: "/donemler", label: "Dönemler" },
    { href: "/soru-havuzu", label: "Soru havuzu" },
    { href: "/ilerleme", label: "İlerleme" },
    { href: "/karsilastirma/gelisim", label: "Karşılaştırma" },
    { href: "/aktarim/akran", label: "Aktarım" },
    { href: "/sonuclar/baslangic-envanteri", label: "Envanter sonuçları" },
    { href: "/sonuclar/ekipler", label: "Ekip sonuçları" },
    { href: "/geri-bildirimlerim", label: "Geri bildirimlerim" },
    { href: "/akran-inceleme-yetkisi", label: "Akran inceleme yetkisi" },
    { href: "/akran-degerlendirme-kayitlari", label: "Akran değerlendirme kayıtları" },
  ],
  // Direktörlük yalnızca toplu sonucu görür (ADR-0005): ekip ve program ortalamaları.
  direktor: [{ href: "/sonuclar/ekipler", label: "Ekip sonuçları" }],
  mentor: [
    { href: "/degerlendirmelerim", label: "Değerlendirmelerim" },
    { href: "/sonuclarim", label: "Sonuçlarım" },
    { href: "/ekip-sonuclarim", label: "Ekip sonuçları" },
    { href: "/geri-bildirimlerim", label: "Geri bildirimlerim" },
  ],
  katilimci: [
    { href: "/degerlendirmelerim", label: "Değerlendirmelerim" },
    { href: "/sonuclarim", label: "Sonuçlarım" },
  ],
};

/**
 * Returns top-bar links for display based on role.
 * This only filters navigation UI; real access control stays in each page and Server Action.
 */
export function getNavItemsForRole(role: Role): readonly NavItem[] {
  return NAV_ITEMS_BY_ROLE[role];
}
