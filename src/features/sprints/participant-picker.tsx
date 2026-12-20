"use client";

// "Katılımcı ekle" (050 EK 1): search the candidates, tick several, add them
// in one go. The action checks session, permission and eligibility again.
import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";

import { addSprintParticipantsAction } from "./actions";
import type { ParticipantCandidate } from "./load-sprint-detail";
import { PARTICIPANT_MESSAGES } from "./schemas";

/** Candidates whose name contains the text (Turkish case-insensitive). */
export function filterCandidates(candidates: readonly ParticipantCandidate[], query: string): ParticipantCandidate[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  if (!needle) return [...candidates];
  return candidates.filter((candidate) => candidate.fullName.toLocaleLowerCase("tr").includes(needle));
}

export function ParticipantPicker({
  sprintId,
  candidates,
}: {
  sprintId: number;
  candidates: readonly ParticipantCandidate[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const visible = useMemo(() => filterCandidates(candidates, query), [candidates, query]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function add() {
    if (selected.size === 0) {
      setMessage({ ok: false, text: PARTICIPANT_MESSAGES.pickSomeone });
      return;
    }
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await addSprintParticipantsAction(sprintId, [...selected]);
        if (result.ok) {
          setSelected(new Set());
          setQuery("");
          setMessage({ ok: true, text: `${result.data.added} kişi sprinte eklendi.` });
        } else {
          setMessage({ ok: false, text: result.message });
        }
      } catch {
        setMessage({ ok: false, text: PARTICIPANT_MESSAGES.addUnexpected });
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="participant-search" className="text-sm font-semibold">
          Kişi ara
        </label>
        <Input
          id="participant-search"
          type="search"
          autoComplete="off"
          placeholder="Ad ya da soyad"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {candidates.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Eklenebilecek aktif kişi yok.</p>
      ) : (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Eklenecek kişiler</legend>
          {visible.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Aramayla eşleşen kişi yok.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto rounded-[var(--radius-field)] border border-[var(--border-default)]">
              {visible.map((candidate) => (
                <li key={candidate.id} className="border-b border-[var(--border-default)] last:border-b-0">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 px-3">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-[var(--bg-inverse)]"
                      checked={selected.has(candidate.id)}
                      onChange={() => toggle(candidate.id)}
                    />
                    <span>{candidate.fullName}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="text-sm text-[var(--text-secondary)] tabular-nums" aria-live="polite">
          {selected.size} kişi seçili
        </span>
        <Button type="button" onClick={add} loading={pending} loadingText="Ekleniyor…" disabled={candidates.length === 0}>
          Seçilenleri ekle
        </Button>
      </div>
      {message ? (
        <StatusMessage variant={message.ok ? "success" : "error"}>{message.text}</StatusMessage>
      ) : null}
    </div>
  );
}
