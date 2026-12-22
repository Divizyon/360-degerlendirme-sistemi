"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

import {
  THEME_CHANGE_EVENT,
  applyTheme,
  nextTheme,
  themeToggleLabel,
  type Theme,
} from "./theme";

function subscribe(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener(THEME_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

function getSnapshot(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getServerSnapshot(): Theme {
  return "light";
}

/** Top-bar theme toggle button (prototype `.nbtn` between search and notifications). */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isDark = theme === "dark";
  const label = themeToggleLabel(theme);

  function handleToggle() {
    const next = nextTheme(theme);
    applyTheme(
      next,
      typeof document !== "undefined" ? document.documentElement : undefined,
      typeof window !== "undefined" ? window.localStorage : undefined,
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
      data-slot="theme-toggle"
      className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-button)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] hover:shadow-[var(--shadow-rest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
    >
      {isDark ? (
        <Sun className="size-[18px]" aria-hidden="true" />
      ) : (
        <Moon className="size-[18px]" aria-hidden="true" />
      )}
    </button>
  );
}
