"use client";

// Üst çubuktaki arama kutusu (plan §1.4). Yazınca (en az 2 karakter, kısa bekleme sonrası) grup başına
// ilk 5 öneri açılır; Enter /arama?q= sayfasına gider; Ctrl+K / ⌘K kutuya odaklar; Esc kapatır.
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { searchSuggestionsAction } from "./actions";
import { SearchResultList } from "./result-list";
import {
  checkQuery,
  MAX_QUERY_LENGTH,
  SEARCH_MESSAGES,
  searchPageHref,
  type SearchGroup,
} from "./search";

const DEBOUNCE_MS = 250;

type Panel =
  | { status: "closed" }
  | { status: "hint"; message: string }
  | { status: "loading" }
  | { status: "results"; groups: SearchGroup[]; query: string }
  | { status: "error"; message: string };

export function SearchBox() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  const panelId = useId();
  const [value, setValue] = useState("");
  const [panel, setPanel] = useState<Panel>({ status: "closed" });
  // Kapalı listeyi aynı sorguyla yeniden açmak için (odaklanınca).
  const [reopen, setReopen] = useState(0);

  // Ctrl+K / ⌘K: kutuya odaklan.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Dışarı tıklayınca kapat.
  useEffect(() => {
    if (panel.status === "closed") return;
    function onPointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node))
        setPanel({ status: "closed" });
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [panel.status]);

  // Yazma durunca öneri iste; eski yanıt yenisinin üstüne yazmaz.
  useEffect(() => {
    const check = checkQuery(value);
    if (check.status === "empty") return;
    if (check.status !== "ok") return;
    const request = ++requestRef.current;
    const timer = window.setTimeout(async () => {
      setPanel({ status: "loading" });
      try {
        const result = await searchSuggestionsAction(check.query);
        if (request !== requestRef.current) return;
        setPanel(
          result.ok
            ? {
                status: "results",
                groups: result.data.groups,
                query: check.query,
              }
            : { status: "error", message: result.message },
        );
      } catch {
        if (request === requestRef.current)
          setPanel({ status: "error", message: SEARCH_MESSAGES.failed });
      }
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [value, reopen]);

  function onChange(next: string) {
    setValue(next);
    const check = checkQuery(next);
    if (check.status === "empty") {
      requestRef.current++;
      setPanel({ status: "closed" });
    } else if (check.status === "tooShort") {
      requestRef.current++;
      setPanel({ status: "hint", message: SEARCH_MESSAGES.tooShort });
    }
  }

  function close() {
    setPanel({ status: "closed" });
  }

  function submit() {
    const check = checkQuery(value);
    if (check.status === "ok") {
      close();
      router.push(searchPageHref(check.query));
    } else if (check.status === "tooShort") {
      setPanel({ status: "hint", message: SEARCH_MESSAGES.tooShort });
    }
  }

  const open = panel.status !== "closed";

  return (
    <div ref={rootRef} className="relative hidden md:block">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="flex w-[260px] items-center gap-2 rounded-[var(--radius-field)] border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-secondary)] focus-within:border-[var(--accent-default)]">
          <Search className="size-[15px] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            name="q"
            value={value}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => {
              if (
                checkQuery(value).status === "ok" &&
                panel.status === "closed"
              )
                setReopen((n) => n + 1);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
            aria-label="Ara: kişi, ekip, soru ya da dönem"
            autoComplete="off"
            placeholder="Kişi, ekip ya da soru ara…"
            className="min-w-0 flex-1 bg-transparent text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]"
          />
          <kbd className="hidden rounded-[var(--radius-button)] border border-[var(--border-card)] px-1.5 py-px text-[11px] lg:inline">
            Ctrl K
          </kbd>
        </label>
      </form>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label="Arama önerileri"
          className="absolute right-0 z-30 mt-2 max-h-[70vh] w-96 overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-pop)]"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              close();
              inputRef.current?.focus();
            }
          }}
        >
          {panel.status === "loading" ? (
            <p
              role="status"
              className="px-2 py-3 text-sm text-[var(--text-secondary)]"
            >
              Aranıyor…
            </p>
          ) : panel.status === "hint" || panel.status === "error" ? (
            <p
              role="status"
              className="px-2 py-3 text-sm text-[var(--text-secondary)]"
            >
              {panel.message}
            </p>
          ) : panel.status === "results" ? (
            panel.groups.length === 0 ? (
              <p
                role="status"
                className="px-2 py-3 text-sm text-[var(--text-secondary)]"
              >
                {SEARCH_MESSAGES.empty}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <SearchResultList
                  groups={panel.groups}
                  headingLevel="h2"
                  onNavigate={close}
                />
                <a
                  href={searchPageHref(panel.query)}
                  onClick={(event) => {
                    event.preventDefault();
                    submit();
                  }}
                  className="rounded-[var(--radius-field)] px-2 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-card)]"
                >
                  Tüm sonuçlar →
                </a>
              </div>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
