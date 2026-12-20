import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  LayoutDashboard,
  TrendingUp,
  MessageSquare,
  Target,
  Upload,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "@/lib/auth/roles";

export type NavItem = {
  href: string;
  label: string;
  mobileLabel?: string;
  icon: LucideIcon;
  matchPrefixes?: readonly string[];
  showPendingBadge?: boolean;
  showUnreadBadge?: boolean;
  /** Shows a lock icon when the user has no peer-review access (display only; the page still checks). */
  lockWithoutPeerReviewAccess?: boolean;
};

export type NavGroup = {
  id: string;
  label: string | null;
  items: readonly NavItem[];
};

export type MobileNavConfig = {
  tabs: readonly NavItem[];
  moreItems: readonly NavItem[];
};

export const ROLE_DISPLAY_LABELS: Record<Role, string> = {
  katilimci: "Katılımcı",
  mentor: "Mentor",
  program_ekibi: "Program ekibi",
  direktor: "Direktör",
};

const NAV_ITEMS = {
  myEvaluations: {
    href: "/degerlendirmelerim",
    label: "Değerlendirmelerim",
    mobileLabel: "Görevler",
    icon: ClipboardCheck,
    matchPrefixes: ["/degerlendirmelerim", "/degerlendirmeler"],
    showPendingBadge: true,
  },
  myResults: {
    href: "/sonuclarim",
    label: "Sonuçlarım",
    mobileLabel: "Sonuçlar",
    icon: BarChart3,
  },
  myComparison: {
    href: "/sonuclarim/karsilastir",
    label: "Karşılaştırma",
    icon: ArrowLeftRight,
  },
  mentorTeamResults: {
    href: "/ekip-sonuclarim",
    label: "Ekip sonuçları",
    icon: Users,
  },
  mentorInventoryProgress: {
    href: "/envanter-gelisimi",
    label: "Envanter gelişimi",
    icon: TrendingUp,
  },
  myFeedbacks: {
    href: "/geri-bildirimlerim",
    label: "Geri bildirimlerim",
    mobileLabel: "Geri bildirim",
    icon: MessageSquare,
  },
  periods: {
    href: "/donemler",
    label: "Dönemler",
    icon: CalendarRange,
  },
  questionBank: {
    href: "/soru-havuzu",
    label: "Soru havuzu",
    icon: BookOpen,
  },
  // Efe (21 Ara): the competencies the questions measure, defined once.
  competencies: {
    href: "/yetkinlikler",
    label: "Yetkinlikler",
    icon: Target,
  },
  imports: {
    href: "/aktarim/akran",
    label: "Aktarım",
    icon: Upload,
    matchPrefixes: ["/aktarim"],
  },
  overview: {
    href: "/genel-bakis",
    label: "Genel bakış",
    icon: LayoutDashboard,
  },
  progress: {
    href: "/ilerleme",
    label: "Katılım takibi",
    icon: Activity,
  },
  teamResults: {
    href: "/sonuclar/ekipler",
    label: "Ekip sonuçları",
    icon: Users,
  },
  inventoryResults: {
    href: "/sonuclar/baslangic-envanteri",
    label: "Envanter sonuçları",
    icon: ClipboardList,
  },
  comparison: {
    href: "/karsilastirma/gelisim",
    label: "Karşılaştırma",
    icon: ArrowLeftRight,
    matchPrefixes: ["/karsilastirma"],
  },
  peerReviewGrants: {
    href: "/akran-inceleme-yetkisi",
    label: "Akran inceleme yetkisi",
    icon: UserCheck,
  },
  peerReviewRecords: {
    href: "/akran-degerlendirme-kayitlari",
    label: "Akran değerlendirme kayıtları",
    icon: FileSearch,
    lockWithoutPeerReviewAccess: true,
  },
  notifications: {
    href: "/bildirimler",
    label: "Bildirimler",
    icon: Bell,
    showUnreadBadge: true,
  },
} as const satisfies Record<string, NavItem>;

const ACCOUNT_NAV_GROUP: NavGroup = {
  id: "account",
  label: "Hesap",
  items: [NAV_ITEMS.notifications],
};

const NAV_GROUPS_BY_ROLE: Record<Role, readonly NavGroup[]> = {
  katilimci: [
    {
      id: "main",
      label: "Benim",
      items: [NAV_ITEMS.myEvaluations, NAV_ITEMS.myResults, NAV_ITEMS.myComparison],
    },
    ACCOUNT_NAV_GROUP,
  ],
  mentor: [
    {
      id: "evaluation",
      label: "Değerlendirme",
      items: [NAV_ITEMS.myEvaluations],
    },
    {
      id: "results",
      label: "Sonuçlar",
      items: [
        NAV_ITEMS.myResults,
        NAV_ITEMS.mentorTeamResults,
        NAV_ITEMS.mentorInventoryProgress,
        NAV_ITEMS.myFeedbacks,
      ],
    },
    ACCOUNT_NAV_GROUP,
  ],
  program_ekibi: [
    // Efe rev34: "Genel bakış" sits at the very top, in its own group without a heading.
    { id: "overview", label: null, items: [NAV_ITEMS.overview] },
    {
      id: "period",
      label: "Dönem",
      items: [NAV_ITEMS.periods, NAV_ITEMS.questionBank, NAV_ITEMS.competencies],
    },
    {
      id: "monitoring",
      label: "İzleme",
      items: [NAV_ITEMS.progress],
    },
    {
      id: "results",
      label: "Sonuçlar",
      items: [NAV_ITEMS.teamResults, NAV_ITEMS.inventoryResults, NAV_ITEMS.comparison],
    },
    {
      id: "mine",
      label: "Benim",
      items: [NAV_ITEMS.myFeedbacks],
    },
    {
      id: "admin",
      label: "Yönetim",
      items: [NAV_ITEMS.peerReviewGrants, NAV_ITEMS.peerReviewRecords],
    },
    // Efe (21 Ara): "Aktarım" is the last menu item, in its own group without a heading;
    // only Hesap (Bildirimler) stays below it, at the bottom of the sidebar for every role.
    { id: "imports", label: null, items: [NAV_ITEMS.imports] },
    ACCOUNT_NAV_GROUP,
  ],
  // Direktörlük yalnızca toplu sonucu görür (ADR-0005): ekip ve program ortalamaları.
  direktor: [
    {
      id: "results",
      label: "Sonuçlar",
      items: [NAV_ITEMS.teamResults],
    },
    ACCOUNT_NAV_GROUP,
  ],
};

const MOBILE_NAV_BY_ROLE: Record<Role, MobileNavConfig> = {
  katilimci: {
    tabs: [NAV_ITEMS.myEvaluations, NAV_ITEMS.myResults, NAV_ITEMS.myComparison],
    moreItems: [],
  },
  mentor: {
    tabs: [
      NAV_ITEMS.myEvaluations,
      NAV_ITEMS.myResults,
      NAV_ITEMS.mentorTeamResults,
      NAV_ITEMS.myFeedbacks,
    ],
    moreItems: [NAV_ITEMS.mentorInventoryProgress],
  },
  program_ekibi: {
    tabs: [NAV_ITEMS.periods, NAV_ITEMS.progress, NAV_ITEMS.teamResults],
    moreItems: [
      NAV_ITEMS.overview,
      NAV_ITEMS.questionBank,
      NAV_ITEMS.competencies,
      NAV_ITEMS.inventoryResults,
      NAV_ITEMS.comparison,
      NAV_ITEMS.myFeedbacks,
      NAV_ITEMS.peerReviewGrants,
      NAV_ITEMS.peerReviewRecords,
      // Efe (21 Ara): "Aktarım" last under "Diğer" too.
      NAV_ITEMS.imports,
    ],
  },
  direktor: {
    tabs: [],
    moreItems: [],
  },
};

/**
 * Returns grouped sidebar navigation items for display based on role.
 * This only filters navigation UI; real access control stays in each page and Server Action.
 */
export function getNavGroupsForRole(role: Role): readonly NavGroup[] {
  return NAV_GROUPS_BY_ROLE[role];
}

/**
 * Returns flat navigation items for display based on role.
 * Preserves the exact order defined in `getNavGroupsForRole`.
 */
export function getNavItemsForRole(role: Role): readonly NavItem[] {
  return NAV_GROUPS_BY_ROLE[role].flatMap((group) => group.items);
}

/**
 * Returns mobile bottom-tab navigation config for a role (at most 5 tabs total including "Diğer").
 */
export function getMobileNavForRole(role: Role): MobileNavConfig {
  return MOBILE_NAV_BY_ROLE[role];
}

/** Returns whether any menu item for this role shows a lock when peer-review access is missing. */
export function roleHasPeerReviewLock(role: Role): boolean {
  return getNavItemsForRole(role).some((item) => item.lockWithoutPeerReviewAccess === true);
}

/** Returns whether any menu item for this role displays a pending-evaluation count badge. */
export function roleHasPendingBadge(role: Role): boolean {
  return getNavItemsForRole(role).some((item) => item.showPendingBadge === true);
}

function normalizePath(path: string): string {
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1);
  }
  return path;
}

function findActiveNavItem(pathname: string, items: readonly NavItem[]): NavItem | null {
  const normalizedPathname = normalizePath(pathname);
  let bestMatch: { item: NavItem; prefixLength: number } | null = null;

  for (const item of items) {
    const prefixes = item.matchPrefixes ?? [item.href];
    for (const rawPrefix of prefixes) {
      const prefix = normalizePath(rawPrefix);
      const isMatch =
        normalizedPathname === prefix || normalizedPathname.startsWith(`${prefix}/`);
      if (!isMatch) continue;

      if (!bestMatch || prefix.length > bestMatch.prefixLength) {
        bestMatch = { item, prefixLength: prefix.length };
      }
    }
  }

  return bestMatch?.item ?? null;
}

/**
 * Finds the matching navigation item `href` for the given pathname (longest prefix wins).
 */
export function findActiveNavHref(pathname: string, items: readonly NavItem[]): string | null {
  return findActiveNavItem(pathname, items)?.href ?? null;
}

/** Pages reachable outside the sidebar menu (e.g. user menu) that still have a title/breadcrumb. */
const STANDALONE_BREADCRUMBS: Record<string, Breadcrumb> = {
  "/profilim": { group: "Hesap", page: "Profilim" },
  "/ayarlar": { group: "Hesap", page: "Ayarlar" },
  "/bildirimler": { group: "Hesap", page: "Bildirimler" },
  "/arama": { group: "Hesap", page: "Arama" },
};

function findStandaloneBreadcrumb(pathname: string): Breadcrumb | null {
  const normalizedPathname = normalizePath(pathname);
  for (const [prefix, crumb] of Object.entries(STANDALONE_BREADCRUMBS)) {
    if (normalizedPathname === prefix || normalizedPathname.startsWith(`${prefix}/`)) {
      return crumb;
    }
  }
  return null;
}

/**
 * Resolves the page title shown in the mobile top bar for the active pathname.
 */
export function getMobilePageTitle(pathname: string, items: readonly NavItem[]): string {
  return (
    findActiveNavItem(pathname, items)?.label ??
    findStandaloneBreadcrumb(pathname)?.page ??
    "360° Değerlendirme"
  );
}

export type Breadcrumb = {
  /** Menu group of the page (e.g. "Dönem"); null when the group has no heading. */
  group: string | null;
  /** Menu label of the page (e.g. "Dönemler"). */
  page: string;
};

/**
 * Breadcrumb for the top bar: the menu group and item that match the pathname
 * (longest prefix wins, so sub-pages like /donemler/yeni show "Dönem › Dönemler").
 * Falls back to standalone pages (e.g. /profilim). Null when no page matches.
 */
export function getBreadcrumb(pathname: string, groups: readonly NavGroup[]): Breadcrumb | null {
  const item = findActiveNavItem(pathname, groups.flatMap((group) => group.items));
  if (item) {
    const group = groups.find((candidate) => candidate.items.includes(item));
    return { group: group?.label ?? null, page: item.label };
  }
  return findStandaloneBreadcrumb(pathname);
}
