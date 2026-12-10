"use client";

// Kapalı + sonuçsuz dönem ilk açıldığında sonuçları otomatik hesaplar (US 1.4.4 AC3).
// StrictMode'da çift çağrıyı önlemek için useRef ile yalnızca bir kez tetikler.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { autoComputeResultsAction } from "./actions";
import { RESULT_MESSAGES } from "./messages";

type AutoComputeStatus = "computing" | "running" | "done" | "error";

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_COUNT = 3;

export function AutoComputeResults({
  periodId,
  initialState = "needed",
}: {
  periodId: string;
  initialState?: "needed" | "running";
}) {
  const router = useRouter();
  const startedRef = useRef(false);
  const [status, setStatus] = useState<AutoComputeStatus>(
    initialState === "running" ? "running" : "computing",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pollCount, setPollCount] = useState(0);

  useEffect(() => {
    if (status !== "computing" || startedRef.current) return;
    startedRef.current = true;

    let cancelled = false;
    void autoComputeResultsAction(periodId)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setStatus("done");
          router.refresh();
          return;
        }
        if (result.message === RESULT_MESSAGES.computeInProgress) {
          setStatus("running");
          return;
        }
        setStatus("error");
        setErrorMessage(result.message);
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(RESULT_MESSAGES.unexpected);
      });

    return () => {
      cancelled = true;
    };
  }, [periodId, router, status]);

  useEffect(() => {
    if (status !== "running" || pollCount >= MAX_POLL_COUNT) return;
    const timer = setTimeout(() => {
      setPollCount((count) => count + 1);
      router.refresh();
    }, POLL_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [pollCount, router, status]);

  if (status === "done") return null;

  if (status === "running") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="text-sm text-[var(--text-secondary)]">
          {RESULT_MESSAGES.computeInProgress}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => router.refresh()}>
          Yenile
        </Button>
      </div>
    );
  }

  if (status === "error") {
    return (
      <p role="alert" className="text-sm text-[var(--status-error-fg)]">
        ✕ {errorMessage ?? RESULT_MESSAGES.computeFailed}
      </p>
    );
  }

  return (
    <p role="status" className="text-sm text-[var(--text-secondary)]">
      {RESULT_MESSAGES.autoComputing}
    </p>
  );
}
