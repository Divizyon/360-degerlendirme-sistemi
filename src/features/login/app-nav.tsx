"use client";

import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { cn } from "cn";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  User,
  UserRound,
} from "lucide-react";

import {
  Dialog,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Tone } from "@/lib/ui-kit/tones";
import type { Role } from "@/lib/auth/roles";
import { PINNED_SIDEBAR_WIDTH, SIDEBAR_RAIL_WIDTH_VAR } from "@/lib/sidebar-mode";
import { useSidebarMode } from "@/lib/sidebar-preference";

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
import { ThemeToggle } from "./theme-toggle";
import { Wordmark360 } from "./wordmark-360";

// Shared sidebar link look (desktop list and tablet rail): rounded row, amber bar on the left when active.
const SIDEBAR_MOTION =
  "duration-[420ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none";
const SIDEBAR_LINK_BASE =
  "relative flex items-center rounded-[var(--radius-button)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";
const SIDEBAR_LINK_ACTIVE =
  "bg-[var(--sidebar-active)] font-semibold text-[var(--sidebar-active-text)] before:absolute before:inset-y-2.5 before:w-[3px] before:rounded-r-[3px] before:bg-[var(--accent-on-inverse)]";
const SIDEBAR_LINK_IDLE =
  "font-medium text-[var(--sidebar-foreground)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-active-text)]";

export const DESKTOP_SIDEBAR_ID = "desktop-sidebar";

/**
 * Whether the desktop menu is open (REV22). Preference off: only the menu button opens it.
 * Preference on: the button is hidden and hover/focus open it. Either way, after a deliberate
 * close (Esc, backdrop, link) it stays closed until the pointer or focus leaves.
 * Efe rev48: "Her zaman açık" (pinned) keeps it open whatever happens.
 */
export function sidebarExpanded(state: {
  pinned?: boolean;
  autoOpen: boolean;
  buttonOpen: boolean;
  hoverOpen: boolean;
  focusOpen: boolean;
  dismissed: boolean;
}): boolean {
  if (state.pinned) return true;
  if (state.dismissed) return false;
  if (state.autoOpen) return state.hoverOpen || state.focusOpen;
  return state.buttonOpen;
}

export type SidebarPresence = { hoverOpen: boolean; focusOpen: boolean; dismissed: boolean };

export type SidebarPresenceEvent =
  | { type: "pointerEnter" }
  | { type: "pointerLeave" }
  /** `keyboard`: the focused element matches :focus-visible (Tab), not focus left behind by a mouse click. */
  | { type: "focusIn"; keyboard: boolean }
  | { type: "focusOut" }
  | { type: "dismiss" }
  | { type: "reopen" };

export const INITIAL_SIDEBAR_PRESENCE: SidebarPresence = { hoverOpen: false, focusOpen: false, dismissed: false };

/**
 * Pointer and focus inputs of the auto-open menu. Only keyboard focus keeps the menu open after
 * the pointer leaves; a link or item focused by a click does not, so the menu does not stick open (Efe).
 */
export function nextSidebarPresence(state: SidebarPresence, event: SidebarPresenceEvent): SidebarPresence {
  switch (event.type) {
    case "pointerEnter":
      return { ...state, hoverOpen: true };
    case "pointerLeave":
      return { ...state, hoverOpen: false, dismissed: false };
    case "focusIn":
      return { ...state, focusOpen: event.keyboard };
    case "focusOut":
      return { ...state, focusOpen: false, dismissed: false };
    case "dismiss":
      return { ...state, dismissed: true };
    case "reopen":
      return { ...state, dismissed: false };
  }
}

function isKeyboardFocus(element: EventTarget): boolean {
  if (!(element instanceof Element)) return false;
  try {
    return element.matches(":focus-visible");
  } catch {
    // Very old browsers without :focus-visible: treat focus as keyboard focus, as before.
    return true;
  }
}

/** Menu button of the desktop rail (REV18): the only way to open the menu; same place when open, then it closes. */
export function SidebarToggle({
  expanded,
  onToggle,
  ref,
}: {
  expanded: boolean;
  onToggle: () => void;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const label = expanded ? "Menüyü kapat" : "Menüyü aç";
  const Icon = expanded ? PanelLeftClose : PanelLeftOpen;
  return (
    <button
      ref={ref}
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={DESKTOP_SIDEBAR_ID}
      aria-label={label}
      title={label}
      data-sidebar-toggle=""
      className={cn(SIDEBAR_LINK_BASE, SIDEBAR_LINK_IDLE, "h-10 w-full shrink-0 pr-3 pl-[14px] text-sm whitespace-nowrap")}
    >
      <span className="flex w-[222px] shrink-0 items-center gap-2.5">
        <Icon className="size-5 shrink-0 opacity-85" aria-hidden="true" />
        <span
          aria-hidden="true"
          className={cn(
            "min-w-0 flex-1 -translate-x-1 text-left whitespace-nowrap opacity-0 transition-[opacity,transform] group-data-[expanded=true]/side:translate-x-0 group-data-[expanded=true]/side:opacity-100",
            SIDEBAR_MOTION,
          )}
        >
          {label}
        </span>
      </span>
    </button>
  );
}

type AppNavProps = {
  role: Role;
  /** "Ad Soyad" for the user button; null/undefined shows the role only. */
  userName?: string | null;
  pendingEvaluationCountPromise: Promise<number> | null;
  /** Unread notification count for the sidebar Bildirimler badge; null/undefined shows no badge. */
  unreadNotificationCountPromise?: Promise<number> | null;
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
  unreadNotificationCountPromise,
  peerReviewAccessPromise,
  notificationBell,
  searchBox,
}: AppNavProps) {
  const pathname = usePathname() ?? "/";
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const asideRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  // REV18: the menu button opens and closes the menu. REV22: with "Menü ayarları" on
  // (device preference, default off) hover/focus opens it too, as before REV18.
  // Efe rev48: one three-way setting; "pinned" keeps the desktop menu open beside the content.
  const sidebarMode = useSidebarMode();
  const autoOpen = sidebarMode === "hover";
  const pinned = sidebarMode === "pinned";
  const [buttonOpen, setButtonOpen] = useState(false);
  // Pointer/focus inputs; `dismissed`: closed on purpose (Esc, backdrop, link, button) while still inside.
  const [presence, updatePresence] = useReducer(nextSidebarPresence, INITIAL_SIDEBAR_PRESENCE);
  const isSidebarExpanded = sidebarExpanded({ pinned, autoOpen, buttonOpen, ...presence });

  // Pinned: links, Esc and page changes never close it, so nothing is left "dismissed" either.
  const collapseSidebar = useCallback(() => {
    if (pinned) return;
    setButtonOpen(false);
    updatePresence({ type: "dismiss" });
  }, [pinned]);

  // Pinned: the content sits beside the open menu (layout.tsx reads the width; desktop only).
  useEffect(() => {
    const root = document.documentElement;
    if (pinned) root.style.setProperty(SIDEBAR_RAIL_WIDTH_VAR, PINNED_SIDEBAR_WIDTH);
    else root.style.removeProperty(SIDEBAR_RAIL_WIDTH_VAR);
    return () => {
      root.style.removeProperty(SIDEBAR_RAIL_WIDTH_VAR);
    };
  }, [pinned]);

  function toggleSidebar() {
    if (isSidebarExpanded) {
      collapseSidebar();
    } else {
      updatePresence({ type: "reopen" });
      setButtonOpen(true);
    }
  }

  useEffect(() => {
    if (!isSidebarExpanded || pinned) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        // Keyboard users inside the menu land back on the button that opened it.
        const active = document.activeElement;
        if (active instanceof HTMLElement && asideRef.current?.contains(active)) toggleRef.current?.focus();
        collapseSidebar();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSidebarExpanded, pinned, collapseSidebar]);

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
      {/* Blurred backdrop behind the expanded desktop sidebar; fades in lockstep with sidebar motion.
          Not with the pinned menu: it sits beside the content, nothing to cover or click away (rev48). */}
      {!pinned && (
      <div
        aria-hidden="true"
        data-sidebar-backdrop=""
        data-visible={isSidebarExpanded ? "true" : "false"}
        onClick={collapseSidebar}
        className={cn(
          "fixed inset-0 z-[25] hidden bg-[var(--sidebar-backdrop)] backdrop-blur-[4px] transition-opacity lg:block",
          SIDEBAR_MOTION,
          isSidebarExpanded ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      )}

      {/* Desktop sidebar (>=1024px): 72px icon rail, opens smoothly to 272px (Efe rev50: was 312px); a long label wraps instead of being cut */}
      <aside
        ref={asideRef}
        id={DESKTOP_SIDEBAR_ID}
        aria-label="Yan menü"
        data-expanded={isSidebarExpanded ? "true" : "false"}
        data-auto-open={autoOpen ? "true" : "false"}
        data-pinned={pinned ? "true" : "false"}
        onMouseEnter={() => updatePresence({ type: "pointerEnter" })}
        onMouseLeave={() => updatePresence({ type: "pointerLeave" })}
        onFocus={(event) => updatePresence({ type: "focusIn", keyboard: isKeyboardFocus(event.target) })}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) updatePresence({ type: "focusOut" });
        }}
        className={cn(
          "hidden border-r border-[var(--sidebar-hover)] bg-[var(--sidebar)] text-[var(--sidebar-foreground)] group/side lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-[72px] lg:flex-col lg:overflow-hidden lg:will-change-[width] lg:transition-[width,box-shadow] lg:data-[expanded=true]:w-[272px] lg:data-[expanded=true]:shadow-[var(--shadow-sidebar)] lg:data-[pinned=true]:shadow-none",
          SIDEBAR_MOTION,
        )}
      >
        <div className="relative flex h-[76px] shrink-0 items-center border-b border-[var(--sidebar-hover)]">
          <Link
            href={homePath}
            onClick={collapseSidebar}
            // rev50: the "360° Değerlendirme" line under the logo is gone; the name stays for screen readers.
            aria-label="Divizyon 360° Değerlendirme"
            className="relative flex h-full w-full items-center rounded-[var(--radius-button)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]"
          >
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-[15px] left-[21px] inline-flex transition-[opacity,transform] group-data-[expanded=true]/side:scale-90 group-data-[expanded=true]/side:opacity-0",
                SIDEBAR_MOTION,
              )}
            >
              <Image
                src="/brand/divizyon-stack-light.svg"
                alt=""
                width={30}
                height={46}
                unoptimized
                loading="eager"
                className="h-[46px] w-[30px] shrink-0"
              />
            </span>
            <span
              className={cn(
                "flex w-[272px] shrink-0 -translate-x-1.5 flex-col gap-1.5 pl-[26px] whitespace-nowrap opacity-0 transition-[opacity,transform] group-data-[expanded=true]/side:translate-x-0 group-data-[expanded=true]/side:opacity-100",
                SIDEBAR_MOTION,
              )}
            >
              <Image
                src="/brand/divizyon-logo-light.svg"
                alt="Divizyon"
                width={1000}
                height={249}
                unoptimized
                loading="eager"
                className="h-[22px] w-auto self-start"
              />
            </span>
          </Link>
        </div>

        {/* REV22: with auto open on the menu opens on hover/focus only, so the button is hidden.
            rev48: the pinned menu is always open, so no button either. */}
        {sidebarMode === "button" && (
          <div className="shrink-0 px-3 pt-3">
            <SidebarToggle ref={toggleRef} expanded={isSidebarExpanded} onToggle={toggleSidebar} />
          </div>
        )}

        <nav aria-label="Ana menü" className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto scrollbar-none px-3 py-3">
          <div className="flex flex-col">
            {groups.map((group, groupIndex) => (
              <div key={group.id} className="flex flex-col gap-0.5">
                {group.label ? (
                  <div
                    className={cn(
                      "relative flex items-end overflow-hidden",
                      groupIndex === 0 ? "h-5 pb-1" : "h-7 pb-1",
                    )}
                  >
                    {groupIndex > 0 ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "pointer-events-none absolute top-1/2 left-3 h-px w-6 -translate-y-1/2 bg-[var(--sidebar-hover)] transition-opacity group-data-[expanded=true]/side:opacity-0",
                          SIDEBAR_MOTION,
                        )}
                      />
                    ) : null}
                    <p
                      className={cn(
                        "w-[222px] shrink-0 -translate-x-1 pl-[14px] text-[11px] leading-4 font-bold tracking-[0.12em] whitespace-nowrap text-[var(--sidebar-muted)] uppercase opacity-0 transition-[opacity,transform] group-data-[expanded=true]/side:translate-x-0 group-data-[expanded=true]/side:opacity-100",
                        SIDEBAR_MOTION,
                      )}
                    >
                      {group.label}
                    </p>
                  </div>
                ) : null}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeHref === item.href;
                  const showPendingBadge = Boolean(
                    item.showPendingBadge && pendingEvaluationCountPromise,
                  );
                  const showUnreadBadge = Boolean(
                    item.showUnreadBadge && unreadNotificationCountPromise,
                  );

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={collapseSidebar}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        SIDEBAR_LINK_BASE,
                        // rev50: a little lower; grows for a label that wraps to two lines.
                        "min-h-10 w-full shrink-0 py-1.5 pr-3 pl-[14px] text-sm",
                        isActive
                          ? cn(SIDEBAR_LINK_ACTIVE, "before:-left-3")
                          : SIDEBAR_LINK_IDLE,
                      )}
                    >
                      <span className="flex min-w-0 flex-1 items-center overflow-hidden">
                        <span className="flex w-[222px] shrink-0 items-center gap-2.5">
                          <Icon
                            className="size-5 shrink-0 opacity-85"
                            aria-hidden="true"
                          />
                          <span
                            className={cn(
                              "min-w-0 flex-1 -translate-x-1 leading-tight [overflow-wrap:anywhere] opacity-0 transition-[opacity,transform] group-data-[expanded=true]/side:translate-x-0 group-data-[expanded=true]/side:opacity-100",
                              SIDEBAR_MOTION,
                            )}
                          >
                            {item.label}
                          </span>
                          {showPendingBadge && pendingEvaluationCountPromise ? (
                            <PendingCountBadge
                              countPromise={pendingEvaluationCountPromise}
                              variant="sidebar"
                            />
                          ) : null}
                          {showUnreadBadge && unreadNotificationCountPromise ? (
                            <PendingCountBadge
                              countPromise={unreadNotificationCountPromise}
                              variant="sidebar"
                              kind="unread"
                            />
                          ) : null}
                          {item.lockWithoutPeerReviewAccess && peerReviewAccessPromise ? (
                            <span
                              className={cn(
                                "ml-auto shrink-0 opacity-0 transition-opacity group-data-[expanded=true]/side:opacity-100",
                                SIDEBAR_MOTION,
                              )}
                            >
                              <PeerReviewLock accessPromise={peerReviewAccessPromise} variant="sidebar" />
                            </span>
                          ) : null}
                        </span>
                      </span>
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
            className="flex flex-1 flex-col items-center gap-2 overflow-y-auto scrollbar-none px-2 py-2"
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
                  const showPendingBadge = Boolean(
                    item.showPendingBadge && pendingEvaluationCountPromise,
                  );
                  const showUnreadBadge = Boolean(
                    item.showUnreadBadge && unreadNotificationCountPromise,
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
                              isActive
                                ? cn(SIDEBAR_LINK_ACTIVE, "before:-left-[14px]")
                                : SIDEBAR_LINK_IDLE,
                            )}
                          >
                            <span className="sr-only">{item.label}</span>
                            <Icon className="size-5 shrink-0" aria-hidden="true" />
                            {showPendingBadge && pendingEvaluationCountPromise ? (
                              <PendingCountBadge
                                countPromise={pendingEvaluationCountPromise}
                                variant="rail"
                              />
                            ) : null}
                            {showUnreadBadge && unreadNotificationCountPromise ? (
                              <PendingCountBadge
                                countPromise={unreadNotificationCountPromise}
                                variant="rail"
                                kind="unread"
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
                            {showPendingBadge && pendingEvaluationCountPromise ? (
                              <PendingCountBadge
                                countPromise={pendingEvaluationCountPromise}
                                variant="tooltip-suffix"
                              />
                            ) : null}
                            {showUnreadBadge && unreadNotificationCountPromise ? (
                              <PendingCountBadge
                                countPromise={unreadNotificationCountPromise}
                                variant="tooltip-suffix"
                                kind="unread"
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

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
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
        </div>
      </header>

      {/* Top bar with brand wordmark and breadcrumb (>=640px) */}
      <header
        data-app-topbar
        className={cn(
          "relative z-20 hidden w-full sm:block sm:pl-[72px] lg:pl-[var(--sidebar-rail-width,72px)] lg:transition-[padding-left]",
          SIDEBAR_MOTION,
        )}
      >
        {/* Same box as <main> (layout.tsx): centred 1440px column right of the 72px rail (Efe rev19). */}
        <div
          data-app-topbar-row=""
          className="mx-auto flex w-full max-w-[1440px] items-center gap-4 px-6 pt-[18px] lg:px-10"
      >
        {/* Prototype has no visible breadcrumb; kept for screen readers. */}
        <nav aria-label="Konum" className="sr-only">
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
        <Link
          href={homePath}
          className="inline-flex shrink-0 items-center rounded-[var(--radius-button)] py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-default)]"
        >
          <Wordmark360 />
        </Link>
        {/* Search box and bell come from the layout; without them the disabled prototype tools show. */}
        <div className="ml-auto flex items-center gap-1.5">
          {searchBox ?? (
            <label
              title="Yakında"
              className="hidden w-[260px] items-center gap-2 rounded-[var(--radius-field)] border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-[var(--text-secondary)] md:flex"
            >
              <Search className="size-[15px] shrink-0" aria-hidden="true" />
              <input
                type="search"
                disabled
                aria-label="Ara (yakında)"
                placeholder="Kişi, ekip ya da soru ara…"
                className="min-w-0 flex-1 cursor-not-allowed bg-transparent outline-none placeholder:text-[var(--text-secondary)]"
              />
              <span aria-hidden="true" className="hidden rounded-[var(--radius-button)] border border-[var(--border-card)] px-1.5 py-px text-[11px] text-[var(--text-secondary)] lg:inline">
                Ctrl K
              </span>
            </label>
          )}
          <ThemeToggle />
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
        className="ml-1 inline-flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-button)] py-[5px] pr-2.5 pl-[5px] text-left text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:shadow-[var(--shadow-rest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[popup-open]:bg-[var(--accent-subtle)]"
      >
        <span
          aria-hidden="true"
          style={{ background: `var(--avatar-${role})` }}
          className="inline-flex size-[34px] items-center justify-center rounded-full border-2 border-[var(--bg-surface)] text-xs font-bold text-[var(--avatar-text)]"
        >
          {userInitials(userName, role)}
        </span>
        <span className="hidden leading-tight lg:block">
          <b className="block text-[13px] font-semibold text-[var(--text-primary)]">
            {userName ?? ROLE_DISPLAY_LABELS[role]}
          </b>
          <span className="block text-[11.5px] text-[var(--text-secondary)]">{ROLE_DISPLAY_LABELS[role]}</span>
        </span>
        <ChevronDown className="size-[15px]" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup className="flex w-60 flex-col rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] shadow-[var(--shadow-pop)] outline-none">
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
