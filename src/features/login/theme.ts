export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme360";
export const THEME_CHANGE_EVENT = "theme360-change";

/** Resolves initial theme: stored preference wins; otherwise follows system preference. */
export function resolveInitialTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === "dark" || stored === "light") return stored;
  return prefersDark ? "dark" : "light";
}

export function nextTheme(current: Theme): Theme {
  return current === "dark" ? "light" : "dark";
}

/** Accessible Turkish label for the toggle button (describes the mode clicking activates). */
export function themeToggleLabel(current: Theme): string {
  return current === "dark" ? "Açık tema" : "Koyu tema";
}

type ThemeTarget = {
  classList: {
    toggle: (token: string, force?: boolean) => boolean | void;
  };
};

type ThemeStorage = Pick<Storage, "setItem">;

/** Applies the theme class to the root element and persists the choice in storage. */
export function applyTheme(theme: Theme, target?: ThemeTarget, storage?: ThemeStorage): void {
  target?.classList.toggle("dark", theme === "dark");
  if (storage) {
    try {
      storage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors (private mode / blocked storage).
    }
  }
}

/**
 * Tiny pre-paint inline script for root layout: sets `.dark` on <html> before first paint
 * to prevent a flash of the wrong theme (matches prototype index.html).
 */
export const THEME_INIT_SCRIPT = `(function(){var t='light';try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');t=s==='dark'||s==='light'?s:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){}document.documentElement.classList.toggle('dark',t==='dark')})()`;
