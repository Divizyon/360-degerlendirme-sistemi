"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { Input } from "@/components/ui/input";
import { selectClassName } from "@/features/period/form-styles";
import { cn } from "@/lib/utils";

import { matchesName } from "./search";

type PersonComboboxProps = {
  label: string;
  people: readonly { id: string; name: string }[];
  value: string;
  onSelect: (id: string) => void;
};

/** Person picker with a search box: a plain list of 50+ names is too long to scan (Yusuf, 22 Aralık). */
export function PersonCombobox({ label, people, value, onSelect }: PersonComboboxProps) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const matches = people.filter((person) => matchesName(person.name, query));

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  function toggle() {
    setQuery("");
    setActive(Math.max(0, people.findIndex((person) => person.id === value)));
    setOpen((current) => !current);
  }
  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }
  function select(personId: string) {
    close();
    if (personId !== value) onSelect(personId);
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => Math.min(matches.length - 1, Math.max(0, current + step)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (matches[active]) select(matches[active].id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative min-w-0 space-y-1.5">
      <span id={`${id}-label`} className="block text-sm font-medium">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={toggle}
        className={cn(selectClassName, "flex cursor-pointer items-center justify-between gap-2 text-left")}
      >
        <span id={`${id}-value`} className="truncate">
          {people.find((person) => person.id === value)?.name ?? "Katılımcı seç"}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </button>
      {open ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 min-w-64 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-pop)]">
          <Input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={matches[active] ? `${id}-option-${active}` : undefined}
            aria-label={`${label} ara`}
            placeholder="İsim yaz…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <ul id={`${id}-list`} role="listbox" aria-label={label} className="mt-2 max-h-72 overflow-y-auto">
            {matches.map((person, index) => (
              <li
                key={person.id}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={person.id === value}
                onPointerMove={() => setActive(index)}
                onClick={() => select(person.id)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center rounded-[var(--radius-button)] px-3 text-[15px]",
                  index === active && "bg-[var(--bg-muted)]",
                  person.id === value && "font-semibold",
                )}
              >
                {person.name}
              </li>
            ))}
          </ul>
          <p role="status" className={matches.length === 0 ? "px-3 py-2 text-sm text-[var(--text-secondary)]" : "sr-only"}>
            {matches.length === 0 ? "Bu isimde katılımcı yok." : `${matches.length} katılımcı`}
          </p>
        </div>
      ) : null}
    </div>
  );
}
