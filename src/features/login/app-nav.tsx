"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { cn } from "cn";
import { Bell, ChevronDown, ChevronRight, MoreHorizontal, Search, User, SlidersHorizontal, UserRound } from "lucide-react";

import {
  Dialog,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { TONE_ICON_CLASSES, type Tone } from "@/features/ui-kit/tones";
import type { Role } from "@/lib/auth/roles";

import { AppLogo } from "./app-logo";
import { getHomePath } from "./home-path";
import {
  ROLE_DISPLAY_LABELS,
  findActiveNavHref,
  getBreadcrumb,
  getMobileNavForRole,
  getMobilePageTitle,
  getNavGroupsForRole,
  getNavItemsForRole,
} from "./nav-items";
import { PendingCountBadge } from "./pending-badge-view";
import { PeerReviewLock } from "./peer-review-lock-view";
import { SignOutButton } from "./sign-out-button";

// Shared sidebar link look (desktop list and tablet rail): rounded row, amber bar on the left when active.
const SIDEBAR_LINK_BASE =
  "relative flex items-center rounded-[var(--radius-button)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";
const SIDEBAR_LINK_ACTIVE =
  "bg-[var(--sidebar-foreground)]/15 font-semibold text-[var(--sidebar-foreground)] before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r-[3px] before:bg-[var(--accent-on-inverse)]";
const SIDEBAR_LINK_IDLE =
  "font-medium text-[var(--sidebar-foreground)]/75 hover:bg-[var(--sidebar-foreground)]/10 hover:text-[var(--sidebar-foreground)]";

type AppNavProps = {
  role: Role;
  /** "Ad Soyad" for the user button; null/undefined shows the role only. */
  userName?: string | null;
  pendingEvaluationCountPromise: Promise<number> | null;
  /** Peer-review access for the menu lock icon; null/undefined shows no lock. */
  peerReviewAccessPromise?: Promise<boolean> | null;
  /** Top-bar bell with its panel (passed in from the layout); undefined shows the disabled bell. */
  notificationBell?: ReactNode;
  /** Top-bar search box (search feature, passed in from the layout); undefined shows the disabled box. */
  searchBox?: ReactNode;
};

export function AppNav({
  role,
  userName,
  pendingEvaluationCountPromise,
  peerReviewAccessPromise,
  notificationBell,
  searchBox,
}: AppNavProps) {
  const pathname = usePathname() ?? "/";
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);

  const groups = getNavGroupsForRole(role);
  const allItems = getNavItemsForRole(role);
  const mobileNav = getMobileNavForRole(role);
  const activeHref = findActiveNavHref(pathname, allItems);
  const mobileTitle = getMobilePageTitle(pathname, allItems);
  const homePath = getHomePath({ status: "ok", role });
  const breadcrumb = getBreadcrumb(pathname, groups);

  const hasMobileBottomNav = mobileNav.tabs.length > 0;
  const isMoreActive = mobileNav.moreItems.some((item) => item.href === activeHref);

  return (
    <div
      data-app-nav="sidebar"
      data-mobile-bottom-nav={hasMobileBottomNav ? "true" : "false"}
      className="contents"
    >
      {/* Desktop sidebar (>=1024px) */}
      <aside
        aria-label="Yan menü"
        className="hidden bg-[var(--sidebar)] text-[var(--sidebar-foreground)] group/side lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-[72px] lg:flex-col lg:overflow-hidden lg:transition-[width,box-shadow] lg:duration-300 lg:hover:w-[264px] lg:hover:shadow-2xl lg:focus-within:w-[264px]"
      >
        <div className="flex h-[76px] items-center border-b border-[var(--sidebar-foreground)]/10 px-[18px]">
          <Link
            href={homePath}
            className="inline-flex rounded-[var(--radius-button)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
          >
            <span className="inline-flex group-hover/side:hidden group-focus-within/side:hidden">
              <AppLogo variant="dark" compact />
            </span>
            <span className="hidden flex-col gap-1.5 whitespace-nowrap group-hover/side:flex group-focus-within/side:flex">
              <AppLogo variant="dark" />
              <small className="text-[12.5px] font-semibold text-[var(--sidebar-foreground)]/90">360° Değerlendirme</small>
            </span>
          </Link>
        </div>

        <nav aria-label="Ana menü" className="flex-1 overflow-y-auto px-3 py-4">
          <div className="flex flex-col gap-5">
            {groups.map((group) => (
              <div key={group.id} className="flex flex-col gap-0.5">
                {group.label ? (
                  <p className="px-[15px] pb-2 text-[11px] font-semibold tracking-[0.12em] whitespace-nowrap text-[var(--sidebar-foreground)]/55 uppercase opacity-0 transition-opacity group-hover/side:opacity-100 group-focus-within/side:opacity-100">
                    {group.label}
                  </p>
                ) : null}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeHref === item.href;
                  const showBadge = Boolean(
                    item.showPendingBadge && pendingEvaluationCountPromise,
                  );

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        SIDEBAR_LINK_BASE,
                        "min-h-[42px] gap-3.5 px-[15px] py-2 text-sm",
                        isActive ? SIDEBAR_LINK_ACTIVE : SIDEBAR_LINK_IDLE,
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                      <span className="flex-1 truncate whitespace-nowrap opacity-0 transition-opacity group-hover/side:opacity-100 group-focus-within/side:opacity-100">{item.label}</span>
                      {showBadge && pendingEvaluationCountPromise ? (
                        <PendingCountBadge
                          countPromise={pendingEvaluationCountPromise}
                          variant="sidebar"
                        />
                      ) : null}
                      {item.lockWithoutPeerReviewAccess && peerReviewAccessPromise ? (
                        <span className="opacity-0 transition-opacity group-hover/side:opacity-100 group-focus-within/side:opacity-100">
                          <PeerReviewLock accessPromise={peerReviewAccessPromise} variant="sidebar" />
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

      </aside>

      {/* Tablet collapsed icon rail (640-1023px) */}
      <Tooltip.Provider delay={200}>
        <aside
          aria-label="Yan menü"
          className="hidden bg-[var(--sidebar)] text-[var(--sidebar-foreground)] sm:fixed sm:inset-y-0 sm:left-0 sm:z-30 sm:flex sm:w-[72px] sm:flex-col lg:hidden"
        >
          <div className="flex items-center justify-center py-6">
            <Link
              href={homePath}
              aria-label="360° Değerlendirme"
              className="inline-flex size-11 items-center justify-center rounded-[var(--radius-button)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
            >
              <AppLogo variant="dark" compact />
            </Link>
          </div>

          <nav
            aria-label="Ana menü"
            className="flex flex-1 flex-col items-center gap-2 overflow-y-auto px-2 py-2"
          >
            {groups.map((group, groupIndex) => (
              <div
                key={group.id}
                className={cn(
                  "flex w-full flex-col items-center gap-1",
                  groupIndex > 0 && "border-t border-[var(--sidebar-foreground)]/15 pt-2",
                )}
              >
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeHref === item.href;
                  const showBadge = Boolean(
                    item.showPendingBadge && pendingEvaluationCountPromise,
                  );

                  return (
                    <Tooltip.Root key={item.href}>
                      <Tooltip.Trigger
                        render={
                          <Link
                            href={item.href}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              SIDEBAR_LINK_BASE,
                              "size-11 justify-center",
                              isActive ? SIDEBAR_LINK_ACTIVE : SIDEBAR_LINK_IDLE,
                            )}
                          >
                            <span className="sr-only">{item.label}</span>
                            <Icon className="size-5 shrink-0" aria-hidden="true" />
                            {showBadge && pendingEvaluationCountPromise ? (
                              <PendingCountBadge
                                countPromise={pendingEvaluationCountPromise}
                                variant="rail"
                              />
                            ) : null}
                            {item.lockWithoutPeerReviewAccess && peerReviewAccessPromise ? (
                              <PeerReviewLock accessPromise={peerReviewAccessPromise} variant="rail" />
                            ) : null}
                          </Link>
                        }
                      />
                      <Tooltip.Portal>
                        <Tooltip.Positioner side="right" sideOffset={8} className="z-50">
                          <Tooltip.Popup className="rounded-[var(--radius-button)] border border-[var(--sidebar-foreground)]/15 bg-[var(--bg-inverse)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-on-inverse)]">
                            {item.label}
                            {showBadge && pendingEvaluationCountPromise ? (
                              <PendingCountBadge
                                countPromise={pendingEvaluationCountPromise}
                                variant="tooltip-suffix"
                              />
                            ) : null}
                          </Tooltip.Popup>
                        </Tooltip.Positioner>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="flex justify-center border-t border-[var(--sidebar-foreground)]/15 p-3">
            <Tooltip.Root>
              <Tooltip.Trigger render={<SignOutButton appearance="sidebar-icon" />} />
              <Tooltip.Portal>
                <Tooltip.Positioner side="right" sideOffset={8} className="z-50">
                  <Tooltip.Popup className="rounded-[var(--radius-button)] border border-[var(--sidebar-foreground)]/15 bg-[var(--bg-inverse)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-on-inverse)]">
                    Çıkış yap
                  </Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          </div>
        </aside>
      </Tooltip.Provider>

      {/* Mobile top bar (<640px) */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 sm:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={homePath}
            aria-label="360° Değerlendirme"
            className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-button)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
          >
            <AppLogo variant="light" compact compactSize="md" />
          </Link>
          <span className="truncate font-heading text-sm font-semibold text-[var(--text-primary)]">
            {mobileTitle}
          </span>
        </div>

        <Popover.Root open={mobileProfileOpen} onOpenChange={setMobileProfileOpen}>
          <Popover.Trigger
            aria-label="Profil menüsü"
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-button)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] focus-visible:shadow-[0_0_0_1px_var(--text-primary)]"
          >
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]">
              <User className="size-5" aria-hidden="true" />
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
              <Popover.Popup className="flex w-52 flex-col gap-2 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-3 text-[var(--text-primary)] outline-none">
                <div className="border-b border-[var(--border-default)] pb-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">Rol</p>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {ROLE_DISPLAY_LABELS[role]}
                  </p>
                </div>
                <Link
                  href="/profilim"
                  onClick={() => setMobileProfileOpen(false)}
                  className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-button)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                >
                  <UserRound className="size-4" aria-hidden="true" /> Profilim
                </Link>
                <Link
                  href="/bildirimler"
                  onClick={() => setMobileProfileOpen(false)}
                  className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-button)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                >
                  <Bell className="size-4" aria-hidden="true" /> Bildirimler
                </Link>
                <Link
                  href="/ayarlar"
                  onClick={() => setMobileProfileOpen(false)}
                  className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-button)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                >
                  <SlidersHorizontal className="size-4" aria-hidden="true" /> Ayarlar
                </Link>
                <SignOutButton className="min-h-11 w-full justify-start" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </header>

      {/* Top bar with breadcrumb (>=640px) */}
      <header
        data-app-topbar
        className="sticky top-0 z-20 hidden min-h-14 items-center border-b border-[var(--border-default)] bg-[var(--bg-page)] px-6 sm:ml-[72px] sm:flex lg:ml-[72px] lg:px-8"
      >
        <nav aria-label="Konum">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm">
            {breadcrumb?.group ? (
              <>
                <li className="text-[var(--text-secondary)]">{breadcrumb.group}</li>
                <li aria-hidden="true" className="text-[var(--text-secondary)]">
                  <ChevronRight className="size-3.5" />
                </li>
              </>
            ) : null}
            <li aria-current="page" className="font-semibold text-[var(--text-primary)]">
              {breadcrumb?.page ?? "360° Değerlendirme"}
            </li>
          </ol>
        </nav>
        {/* Search box and bell come from the layout; without them the disabled prototype tools show. */}
        <div className="ml-auto flex items-center gap-1.5">
          {searchBox ?? (
            <label
              title="Yakında"
              className="hidden w-64 items-center gap-2 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-secondary)] opacity-70 md:flex"
            >
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <input
                type="search"
                disabled
                aria-label="Ara (yakında)"
                placeholder="Kişi, ekip ya da soru ara…"
                className="min-w-0 flex-1 cursor-not-allowed bg-transparent outline-none"
              />
            </label>
          )}
          {notificationBell ?? (
            <button
              type="button"
              disabled
              title="Yakında"
              aria-label="Bildirimler (yakında)"
              className="inline-flex size-10 cursor-not-allowed items-center justify-center rounded-[var(--radius-button)] text-[var(--text-secondary)] opacity-60"
            >
              <Bell className="size-[18px]" aria-hidden="true" />
            </button>
          )}
          <UserMenu role={role} userName={userName ?? null} />
        </div>
      </header>

      {/* Mobile bottom tab bar (<640px) */}
      {hasMobileBottomNav ? (
        <nav
          aria-label="Alt menü"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-default)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] sm:hidden"
        >
          <div className="flex items-stretch">
            {mobileNav.tabs.map((item) => {
              const Icon = item.icon;
              const isActive = activeHref === item.href;
              const showBadge = Boolean(
                item.showPendingBadge && pendingEvaluationCountPromise,
              );

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-start gap-1 border-t-[3px] px-0.5 pt-2 pb-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]",
                    isActive
                      ? "border-t-[var(--accent-default)] text-[var(--text-primary)]"
                      : "border-t-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="size-5" aria-hidden="true" />
                    {showBadge && pendingEvaluationCountPromise ? (
                      <PendingCountBadge
                        countPromise={pendingEvaluationCountPromise}
                        variant="mobile"
                      />
                    ) : null}
                  </span>
                  <span className="w-full break-words leading-tight text-balance">
                    {item.mobileLabel ?? item.label}
                  </span>
                </Link>
              );
            })}

            {mobileNav.moreItems.length > 0 ? (
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
                aria-haspopup="dialog"
                className={cn(
                  "flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-start gap-1 border-t-[3px] px-0.5 pt-2 pb-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]",
                  isMoreActive
                    ? "border-t-[var(--accent-default)] text-[var(--text-primary)]"
                    : "border-t-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                <MoreHorizontal className="size-5" aria-hidden="true" />
                <span className="w-full break-words leading-tight">Diğer</span>
              </button>
            ) : null}
          </div>
        </nav>
      ) : null}

      {/* Mobile "Diğer" bottom sheet */}
      {mobileNav.moreItems.length > 0 ? (
        <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
          <DialogPopup placement="bottom">
            <DialogHeader>
              <DialogTitle>Diğer sayfalar</DialogTitle>
            </DialogHeader>
            <nav aria-label="Diğer menü öğeleri" className="mt-4 flex flex-col gap-1">
              {mobileNav.moreItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeHref === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-[var(--radius-button)] border-l-[3px] px-3 py-2 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                      isActive
                        ? "border-l-[var(--accent-default)] bg-[var(--accent-subtle)] font-semibold text-[var(--text-primary)]"
                        : "border-l-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.lockWithoutPeerReviewAccess && peerReviewAccessPromise ? (
                      <PeerReviewLock accessPromise={peerReviewAccessPromise} variant="mobile-sheet" />
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </DialogPopup>
        </Dialog>
      ) : null}
    </div>
  );
}

/**
 * Prototype ROLES colours for the avatar (pe amber, dir blue, men lavender, kat green),
 * approximated with globals.css tones; there is no lavender token, so the mentor uses warning.
 */
export const ROLE_AVATAR_TONES: Record<Role, Tone> = {
  program_ekibi: "accent",
  direktor: "info",
  mentor: "warning",
  katilimci: "success",
};

/** "Elif Kaya" -> "EK"; without a name, the first letter of the role. */
export function userInitials(userName: string | null, role: Role): string {
  const source = userName?.trim() || ROLE_DISPLAY_LABELS[role];
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, userName ? 2 : 1)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr"))
    .join("");
}

/** Top-right user button (prototype): avatar, name, role; menu with Profilim and Ayarlar links and Çıkış yap. */
function UserMenu({ role, userName }: { role: Role; userName: string | null }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label="Kullanıcı menüsü"
        className="ml-1 inline-flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-button)] py-1 pr-2 pl-1 text-left transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[popup-open]:bg-[var(--accent-subtle)]"
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-9 items-center justify-center rounded-full text-xs font-semibold",
            TONE_ICON_CLASSES[ROLE_AVATAR_TONES[role]],
          )}
        >
          {userInitials(userName, role)}
        </span>
        <span className="hidden leading-tight lg:block">
          <b className="block text-[13px] font-semibold text-[var(--text-primary)]">
            {userName ?? ROLE_DISPLAY_LABELS[role]}
          </b>
          <span className="block text-[11.5px] text-[var(--text-secondary)]">{ROLE_DISPLAY_LABELS[role]}</span>
        </span>
        <ChevronDown className="size-4 text-[var(--text-secondary)]" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup className="flex w-60 flex-col rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] shadow-lg outline-none">
            <div className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-[0.08em] text-[var(--text-secondary)] uppercase">
              Rol
            </div>
            <p className="flex items-center gap-2 px-3 py-2 text-sm font-semibold">
              <User className="size-4" aria-hidden="true" />
              {ROLE_DISPLAY_LABELS[role]}
            </p>
            <hr className="my-1 border-[var(--border-default)]" />
            <Link
              href="/profilim"
              onClick={() => setOpen(false)}
              className="flex min-h-9 items-center gap-2.5 rounded-[var(--radius-button)] px-3 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
            >
              <UserRound className="size-4" aria-hidden="true" /> Profilim
            </Link>
            <Link
              href="/ayarlar"
              onClick={() => setOpen(false)}
              className="flex min-h-9 items-center gap-2.5 rounded-[var(--radius-button)] px-3 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" /> Ayarlar
            </Link>
            <hr className="my-1 border-[var(--border-default)]" />
            <SignOutButton className="w-full justify-start text-[var(--status-error-fg)]" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
