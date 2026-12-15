"use client";

import * as React from "react";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { cn } from "cn";
import { MoreHorizontal, User } from "lucide-react";

import {
  Dialog,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Role } from "@/lib/auth/roles";

import { AppLogo } from "./app-logo";
import { getHomePath } from "./home-path";
import {
  ROLE_DISPLAY_LABELS,
  findActiveNavHref,
  getMobileNavForRole,
  getMobilePageTitle,
  getNavGroupsForRole,
  getNavItemsForRole,
  type NavItem,
} from "./nav-items";
import { SignOutButton } from "./sign-out-button";

type AppNavProps = {
  role: Role;
  pendingEvaluationCount: number;
  children: React.ReactNode;
};

export function AppNav({ role, pendingEvaluationCount, children }: AppNavProps) {
  const pathname = usePathname() ?? "/";
  const [moreOpen, setMoreOpen] = useState(false);

  const groups = getNavGroupsForRole(role);
  const allItems = getNavItemsForRole(role);
  const mobileNav = getMobileNavForRole(role);
  const activeHref = findActiveNavHref(pathname, allItems);
  const mobileTitle = getMobilePageTitle(pathname, allItems);
  const homePath = getHomePath({ status: "ok", role });

  const hasMobileBottomNav = mobileNav.tabs.length > 0;
  const isMoreActive = mobileNav.moreItems.some((item) => item.href === activeHref);

  function getBadgeCount(item: NavItem): number {
    return item.showPendingBadge && pendingEvaluationCount > 0 ? pendingEvaluationCount : 0;
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      {/* Desktop sidebar (>=1024px) */}
      <aside
        aria-label="Yan menü"
        className="hidden bg-[var(--sidebar)] text-[var(--sidebar-foreground)] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-[236px] lg:flex-col"
      >
        <div className="px-5 py-7">
          <Link
            href={homePath}
            className="inline-flex rounded-[var(--radius-button)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
          >
            <AppLogo variant="dark" />
          </Link>
        </div>

        <nav aria-label="Ana menü" className="flex-1 overflow-y-auto px-3 py-2">
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.id} className="flex flex-col gap-1">
                {group.label ? (
                  <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-[0.04em] text-[var(--sidebar-foreground)]/70 uppercase">
                    {group.label}
                  </p>
                ) : null}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeHref === item.href;
                  const badgeCount = getBadgeCount(item);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-[var(--radius-button)] border-l-[3px] px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                        isActive
                          ? "border-l-[var(--accent-on-inverse)] bg-[var(--sidebar-foreground)]/10 font-semibold text-[var(--sidebar-foreground)]"
                          : "border-l-transparent font-medium text-[var(--sidebar-foreground)]/70 hover:bg-[var(--sidebar-foreground)]/10 hover:text-[var(--sidebar-foreground)]",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {badgeCount > 0 ? (
                        <span className="rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs leading-none font-semibold text-[var(--text-primary)] tabular-nums">
                          {badgeCount}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        <div className="border-t border-[var(--sidebar-foreground)]/15 p-3">
          <SignOutButton appearance="sidebar" />
        </div>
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
                  const badgeCount = getBadgeCount(item);
                  const tooltipText =
                    badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label;

                  return (
                    <Tooltip.Root key={item.href}>
                      <Tooltip.Trigger
                        render={
                          <Link
                            href={item.href}
                            aria-label={tooltipText}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "relative inline-flex size-11 items-center justify-center rounded-[var(--radius-button)] border-l-[3px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                              isActive
                                ? "border-l-[var(--accent-on-inverse)] bg-[var(--sidebar-foreground)]/10 text-[var(--sidebar-foreground)]"
                                : "border-l-transparent text-[var(--sidebar-foreground)]/70 hover:bg-[var(--sidebar-foreground)]/10 hover:text-[var(--sidebar-foreground)]",
                            )}
                          >
                            <Icon className="size-5 shrink-0" aria-hidden="true" />
                            {badgeCount > 0 ? (
                              <span
                                aria-hidden="true"
                                className="absolute top-1 right-1 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] leading-none font-semibold text-[var(--text-primary)] tabular-nums"
                              >
                                {badgeCount}
                              </span>
                            ) : null}
                          </Link>
                        }
                      />
                      <Tooltip.Portal>
                        <Tooltip.Positioner side="right" sideOffset={8} className="z-50">
                          <Tooltip.Popup className="rounded-[var(--radius-button)] border border-[var(--sidebar-foreground)]/15 bg-[var(--bg-inverse)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-on-inverse)]">
                            {tooltipText}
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
            <AppLogo variant="light" compact />
          </Link>
          <span className="truncate font-heading text-sm font-semibold text-[var(--text-primary)]">
            {mobileTitle}
          </span>
        </div>

        <Popover.Root>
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
              <Popover.Popup className="flex w-52 flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-3 text-[var(--text-primary)] outline-none">
                <div className="border-b border-[var(--border-default)] pb-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">Rol</p>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {ROLE_DISPLAY_LABELS[role]}
                  </p>
                </div>
                <SignOutButton className="min-h-11 w-full justify-start" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </header>

      {/* Main content */}
      <div className="flex flex-1 flex-col sm:pl-[72px] lg:pl-[236px]">
        <div
          className={cn(
            "flex w-full max-w-[1200px] flex-1 flex-col px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8",
            hasMobileBottomNav && "pb-20 sm:pb-6 lg:pb-8",
          )}
        >
          {children}
        </div>
      </div>

      {/* Mobile bottom tab bar (<640px) */}
      {hasMobileBottomNav ? (
        <nav
          aria-label="Alt menü"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-default)] bg-[var(--bg-surface)] sm:hidden"
        >
          <div className="flex items-stretch">
            {mobileNav.tabs.map((item) => {
              const Icon = item.icon;
              const isActive = activeHref === item.href;
              const badgeCount = getBadgeCount(item);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 border-t-[3px] px-1 py-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]",
                    isActive
                      ? "border-t-[var(--accent-default)] text-[var(--text-primary)]"
                      : "border-t-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="size-5" aria-hidden="true" />
                    {badgeCount > 0 ? (
                      <span className="absolute -top-1.5 -right-3 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] leading-none font-semibold text-[var(--text-primary)] tabular-nums">
                        {badgeCount}
                      </span>
                    ) : null}
                  </span>
                  <span className="max-w-full truncate leading-tight">{item.label}</span>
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
                  "flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-1 border-t-[3px] px-1 py-1.5 text-center text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]",
                  isMoreActive
                    ? "border-t-[var(--accent-default)] text-[var(--text-primary)]"
                    : "border-t-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                <MoreHorizontal className="size-5" aria-hidden="true" />
                <span className="leading-tight">Diğer</span>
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
