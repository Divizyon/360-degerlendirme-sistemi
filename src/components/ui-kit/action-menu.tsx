"use client";

// Efe (23 Ara): small outline "İşlemler" button that opens a list of page links, for secondary pages that would
// otherwise fill a toolbar with buttons. Same popup look as the shared selects (PeriodSelect, FilterSelect), built
// on @base-ui Menu. Keyboard: arrows, Enter, Esc (Menu's own). Without the script the same links are listed.
import { Menu } from "@base-ui/react/menu";
import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export type ActionMenuItem = { label: string; href: string };

export function ActionMenu({ label = "İşlemler", items }: { label?: string; items: readonly ActionMenuItem[] }) {
  if (items.length === 0) return null;
  return (
    <>
      <Menu.Root modal={false}>
        <Menu.Trigger className={buttonVariants({ variant: "outline", size: "sm" })}>
          {label}
          <ChevronDown aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner sideOffset={6} align="end" collisionPadding={16} className="z-50 outline-none">
            <Menu.Popup className="max-w-[calc(100vw-2rem)] min-w-[var(--anchor-width)] rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 text-[var(--text-primary)] shadow-xl outline-none">
              {items.map((item) => (
                <Menu.LinkItem
                  key={item.href}
                  closeOnClick
                  render={<Link href={item.href} />}
                  className="flex min-h-11 cursor-pointer items-center rounded-[var(--radius-field)] px-3 text-sm font-semibold outline-none select-none data-[highlighted]:bg-[var(--accent-subtle)] sm:min-h-10"
                >
                  {item.label}
                </Menu.LinkItem>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <noscript>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          {items.map((item) => (
            <li key={item.href}>
              <a href={item.href} className="underline">
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </noscript>
    </>
  );
}
