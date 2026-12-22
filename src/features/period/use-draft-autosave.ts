"use client";

// Taslak değerlendirmeler: React wiring of draft-saver.ts for a create flow.
// The flow passes a snapshot of its state on every render; the hook saves it
// (step change at once, other changes after 1.5 s, best effort when leaving).
import { useEffect, useState } from "react";

import { createDraftSaver, type DraftSaveStatus, type DraftSaver, type DraftSnapshot } from "./draft-saver";
import { draftResumeHref, type DraftKind, type OpenedDraft } from "./evaluation-drafts";
import { deleteEvaluationDraftAction, saveEvaluationDraftAction } from "./evaluation-drafts-actions";

export type DraftAutosave = {
  status: DraftSaveStatus;
  /** The flow created its periods: stop saving and delete the draft. */
  complete: () => Promise<void>;
  /** "Taslak kaydet"; false when it could not be saved. */
  saveNow: () => Promise<boolean>;
  /** After a conflict or a deleted draft: keep what is on screen as a new draft. */
  saveAsNew: () => Promise<void>;
  /** After a conflict: open the latest saved version (a full load, so the flow starts from it). */
  reload: () => void;
};

export function useDraftAutosave({
  kind,
  draft,
  snapshot,
}: {
  kind: DraftKind;
  draft: Pick<OpenedDraft, "id" | "version"> | null;
  snapshot: DraftSnapshot;
}): DraftAutosave {
  const [status, setStatus] = useState<DraftSaveStatus>({ kind: "idle" });
  // Made once, from where the flow starts (the first render's snapshot).
  const [saver] = useState<DraftSaver>(() =>
    createDraftSaver({
      kind,
      draft: draft ? { id: draft.id, version: draft.version } : null,
      baseline: snapshot,
      save: saveEvaluationDraftAction,
      remove: (id) => deleteEvaluationDraftAction({ id }),
      onStatus: setStatus,
      onCreated(id) {
        // The draft's link stays in the address bar (refresh or share opens it);
        // no navigation, so nothing the flow holds is lost.
        const url = new URL(window.location.href);
        url.searchParams.set("taslak", id);
        window.history.replaceState(window.history.state, "", url);
      },
    }),
  );

  const key = JSON.stringify(snapshot);
  useEffect(() => {
    saver.change(JSON.parse(key) as DraftSnapshot);
  }, [saver, key]);

  useEffect(() => {
    // Leaving: save what is waiting (best effort; the request may not finish).
    const onPageHide = () => void saver.flush();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      void saver.flush();
    };
  }, [saver]);

  return {
    status,
    async complete() {
      // The draft is deleted now: with its link still in the address bar the page's next
      // refresh would show "Taslak açılamadı" in place of the result.
      const url = new URL(window.location.href);
      if (url.searchParams.has("taslak")) {
        url.searchParams.delete("taslak");
        window.history.replaceState(window.history.state, "", url);
      }
      await saver.complete();
    },
    saveNow: saver.saveNow,
    saveAsNew: saver.saveAsNew,
    reload() {
      const id = saver.draftId();
      if (id === null) return;
      const iterationId = snapshot.iterationId;
      window.location.assign(draftResumeHref({ id, kind, iterationId }));
    },
  };
}
