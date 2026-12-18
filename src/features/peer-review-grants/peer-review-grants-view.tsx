"use client";

// Akran inceleme yetkisi ekranı (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
// Kendine yetki verme düğmesi gösterilmez (AC6, arayüz tarafı); sunucu ve veritabanı ayrıca reddeder.
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Clock, Eye, EyeOff, Globe, Lock, Search, Users } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

import type { PeerReviewGrantsPageData, PeerReviewMemberRow } from "./load-peer-review-grants";
import { PEER_REVIEW_GRANT_MESSAGES, REVOKE_REASON_MAX_LENGTH } from "./rules";
import { type RevokePeerReviewData, type RevokePeerReviewInput, revokePeerReviewSchema } from "./schemas";

type GrantAction = (input: unknown) => Promise<ActionResult<{ userId: string }>>;

type Feedback = { type: "success" | "error"; message: string };

type FilterMode = "all" | "granted" | "ungranted";

type PeerReviewGrantsViewProps = {
  data: PeerReviewGrantsPageData;
  onGrant: GrantAction;
  onRevoke: GrantAction;
};

const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("tr");
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase("tr");
}

// Küçük buton görünür boyunu korur, tıklanabilir alan 44px olur (design-rules §5, Dokunma hedefi).
const SMALL_TOUCH_TARGET = "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2";

export function PeerReviewGrantsView({ data, onGrant, onRevoke }: PeerReviewGrantsViewProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [grantTarget, setGrantTarget] = useState<PeerReviewMemberRow | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<PeerReviewMemberRow | null>(null);
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [historyOpen, setHistoryOpen] = useState(false);

  const grantedMembers = data.members.filter((m) => m.activeGrant !== null);
  const totalCount = data.members.length;
  const grantedPct = totalCount > 0 ? Math.round((grantedMembers.length / totalCount) * 100) : 0;

  const normalizedQuery = query.trim().toLocaleLowerCase("tr");
  const visibleMembers = data.members.filter((m) => {
    if (filterMode === "granted" && m.activeGrant === null) return false;
    if (filterMode === "ungranted" && m.activeGrant !== null) return false;
    if (normalizedQuery && !m.fullName.toLocaleLowerCase("tr").includes(normalizedQuery)) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {feedback && <FeedbackMessage feedback={feedback} />}

      {/* Top info + KPI summary row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="flex flex-col gap-4 p-5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Bu yetki ne sağlar?</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-2 rounded-[var(--radius-card)] bg-[var(--bg-card)] p-3.5">
                <span className="flex size-8 items-center justify-center rounded-[var(--radius-button)] bg-[var(--bg-surface)] text-[var(--accent-text)]">
                  <Eye aria-hidden="true" className="size-4" />
                </span>
                <p className="text-xs text-[var(--text-primary)]">
                  <b className="block font-semibold">Ne görebilir?</b>
                  Kimin kimi değerlendirdiğini ve soru bazındaki yanıtları.
                </p>
              </div>
              <div className="flex flex-col gap-2 rounded-[var(--radius-card)] bg-[var(--bg-card)] p-3.5">
                <span className="flex size-8 items-center justify-center rounded-[var(--radius-button)] bg-[var(--bg-surface)] text-[var(--accent-text)]">
                  <Globe aria-hidden="true" className="size-4" />
                </span>
                <p className="text-xs text-[var(--text-primary)]">
                  <b className="block font-semibold">Kapsam</b>
                  Yetki bütün programı kapsar.
                </p>
              </div>
              <div className="flex flex-col gap-2 rounded-[var(--radius-card)] bg-[var(--bg-card)] p-3.5">
                <span className="flex size-8 items-center justify-center rounded-[var(--radius-button)] bg-[var(--bg-surface)] text-[var(--accent-text)]">
                  <EyeOff aria-hidden="true" className="size-4" />
                </span>
                <p className="text-xs text-[var(--text-primary)]">
                  <b className="block font-semibold">Anonimlik</b>
                  Sonuç ekranlarındaki anonimlik kuralları değişmez.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-[var(--border-card)] bg-[var(--accent-subtle)]">
          <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Yetkili kişiler</p>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-4xl font-semibold text-[var(--text-primary)]">
                  {grantedMembers.length}
                </span>
                <span className="text-base text-[var(--text-secondary)]">/ {totalCount}</span>
              </div>
            </div>
            {grantedMembers.length > 0 ? (
              <div className="flex items-center gap-2.5">
                <div className="flex -space-x-2">
                  {grantedMembers.slice(0, 4).map((m) => (
                    <span
                      key={m.userId}
                      title={m.fullName}
                      className="flex size-8 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-muted)] text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {getInitials(m.fullName)}
                    </span>
                  ))}
                </div>
                <p className="min-w-0 truncate text-xs text-[var(--text-secondary)]">
                  {grantedMembers.map((m) => m.fullName).join(", ")}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">Henüz yetkili kişi yok.</p>
            )}
            <div className="h-2 w-full overflow-hidden rounded-[var(--radius-button)] bg-[var(--bg-muted)]">
              <div
                className="h-full rounded-[var(--radius-button)] bg-[var(--accent-default)]"
                style={{ width: `${grantedPct}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter bar + Members table */}
      <section aria-labelledby="peer-review-members" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="peer-review-members" className="sr-only">
            Program ekibi
          </h2>
          <div className="relative w-full sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-secondary)]"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="İsim ara…"
              aria-label="Program ekibi üyesi ara"
              className="h-10 w-full rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-default)] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Yetki durumu filtresi">
            {(
              [
                ["all", "Tümü"],
                ["granted", "Yetkili"],
                ["ungranted", "Yetkisiz"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilterMode(value)}
                className={`rounded-[var(--radius-button)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterMode === value
                    ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-card)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {data.members.length === 0 ? (
          <EmptyState
            icon={<Users />}
            titleAs="h3"
            title="Program ekibi üyesi yok"
            description="Yetki verilebilecek program ekibi üyesi bulunamadı."
          />
        ) : visibleMembers.length === 0 ? (
          <EmptyState
            icon={<Users />}
            titleAs="h3"
            title="Eşleşen üye yok"
            description="Aramayı ya da yetki filtresini değiştirin."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <Table>
              <TableCaption className="sr-only">Program ekibi üyeleri ve akran inceleme yetkileri</TableCaption>
              <TableHeader>
                <TableRow className="bg-[var(--bg-card)] hover:bg-[var(--bg-card)]">
                  <TableHead scope="col">Kişi</TableHead>
                  <TableHead scope="col">Yetkiyi veren</TableHead>
                  <TableHead scope="col">Verilme tarihi</TableHead>
                  <TableHead scope="col" className="text-right">
                    Yetki
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleMembers.map((member) => {
                  const hasGrant = member.activeGrant !== null;
                  return (
                    <TableRow
                      key={member.userId}
                      className={hasGrant ? "bg-[var(--accent-subtle)]" : undefined}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)] text-xs font-semibold text-[var(--text-primary)]">
                            {getInitials(member.fullName)}
                          </span>
                          <div className="flex flex-col gap-0.5">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {member.fullName}
                              {member.isSelf && (
                                <span className="ml-1.5 inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                                  siz
                                </span>
                              )}
                            </span>
                            {!member.isProgramTeam && (
                              <span className="text-xs text-[var(--text-secondary)]">
                                Artık program ekibinde değil
                              </span>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {member.activeGrant ? (
                          <span className="inline-flex items-center gap-2 text-sm">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[10px] font-semibold text-[var(--text-primary)]">
                              {getInitials(member.activeGrant.grantedByName)}
                            </span>
                            <span>{member.activeGrant.grantedByName}</span>
                          </span>
                        ) : (
                          <span className="text-sm text-[var(--text-secondary)]">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {member.activeGrant ? (
                          <time dateTime={member.activeGrant.grantedAt} className="text-sm tabular-nums">
                            {formatDateTime(member.activeGrant.grantedAt)}
                          </time>
                        ) : (
                          <span className="text-sm text-[var(--text-secondary)]">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-2.5">
                          {hasGrant ? (
                            <Badge variant="success">Yetkili</Badge>
                          ) : (
                            <Badge variant="neutral">Yetki yok</Badge>
                          )}
                          <MemberAction
                            member={member}
                            onGrant={() => {
                              setFeedback(null);
                              setGrantTarget(member);
                            }}
                            onRevoke={() => {
                              setFeedback(null);
                              setRevokeTarget(member);
                            }}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {/* Collapsible history */}
      <Card>
        <CardContent className="p-0">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            aria-expanded={historyOpen}
            className="flex w-full items-center gap-3 p-5 text-left"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-button)] bg-[var(--bg-card)] text-[var(--text-secondary)]">
              <Clock aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-[var(--text-primary)]">
                Geri alınan yetkiler
              </span>
              <span className="block text-xs text-[var(--text-secondary)] tabular-nums">
                {data.history.length} kayıt
              </span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`size-5 text-[var(--text-secondary)] transition-transform ${
                historyOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {historyOpen && (
            <div className="border-t border-[var(--border-default)] p-5">
              {data.history.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">Henüz geri alınan yetki yok.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableCaption className="sr-only">Geri alınan akran inceleme yetkileri</TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">Ad soyad</TableHead>
                        <TableHead scope="col">Yetkiyi veren</TableHead>
                        <TableHead scope="col">Verilme tarihi</TableHead>
                        <TableHead scope="col">Geri alan</TableHead>
                        <TableHead scope="col">Geri alınma tarihi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.history.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="font-medium">{row.userName}</TableCell>
                          <TableCell>{row.grantedByName}</TableCell>
                          <TableCell>
                            <time dateTime={row.grantedAt}>{formatDateTime(row.grantedAt)}</time>
                          </TableCell>
                          <TableCell>{row.revokedByName}</TableCell>
                          <TableCell>
                            <time dateTime={row.revokedAt}>{formatDateTime(row.revokedAt)}</time>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <GrantDialog
        member={grantTarget}
        onClose={() => setGrantTarget(null)}
        onGrant={onGrant}
        onDone={setFeedback}
      />
      <RevokeDialog
        member={revokeTarget}
        onClose={() => setRevokeTarget(null)}
        onRevoke={onRevoke}
        onDone={setFeedback}
      />
    </div>
  );
}

function MemberAction({
  member,
  onGrant,
  onRevoke,
}: {
  member: PeerReviewMemberRow;
  onGrant: () => void;
  onRevoke: () => void;
}) {
  if (member.activeGrant) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={SMALL_TOUCH_TARGET}
        onClick={onRevoke}
        aria-label={`${member.fullName} için yetkiyi geri al`}
      >
        Yetkiyi geri al
      </Button>
    );
  }
  if (member.isSelf) {
    return (
      <span
        title="Kendinize yetki veremezsiniz"
        className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]"
      >
        <Lock aria-hidden="true" className="size-3.5" />
        Kendiniz
      </span>
    );
  }
  if (!member.isProgramTeam) return null;
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className={SMALL_TOUCH_TARGET}
      onClick={onGrant}
      aria-label={`${member.fullName} için yetki ver`}
    >
      Yetki ver
    </Button>
  );
}

function FeedbackMessage({ feedback }: { feedback: Feedback }) {
  return (
    <StatusMessage variant={feedback.type === "error" ? "error" : "success"} className="text-base">
      {feedback.message}
    </StatusMessage>
  );
}

function GrantDialog({
  member,
  onClose,
  onGrant,
  onDone,
}: {
  member: PeerReviewMemberRow | null;
  onClose: () => void;
  onGrant: GrantAction;
  onDone: (feedback: Feedback) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    if (!member) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await onGrant({ userId: member.userId });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        onDone({ type: "success", message: `${PEER_REVIEW_GRANT_MESSAGES.granted} (${member.fullName})` });
        onClose();
      } catch {
        setError(PEER_REVIEW_GRANT_MESSAGES.grantFailed);
      }
    });
  }

  return (
    <AlertDialog
      open={member !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) {
          setError(null);
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Akran inceleme yetkisi verilsin mi?</AlertDialogTitle>
          <AlertDialogDescription>
            {member?.fullName}, akran değerlendirmelerinde kimin kimi değerlendirdiğini ve soru bazındaki yanıtları
            görebilecek. Yetkiyi istediğiniz zaman geri alabilirsiniz.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <FieldError>{error}</FieldError>}
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={isPending}>
            Vazgeç
          </AlertDialogCancel>
          <AlertDialogAction type="button" onClick={confirm} disabled={isPending}>
            {isPending ? "Veriliyor…" : "Yetki ver"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RevokeDialog({
  member,
  onClose,
  onRevoke,
  onDone,
}: {
  member: PeerReviewMemberRow | null;
  onClose: () => void;
  onRevoke: GrantAction;
  onDone: (feedback: Feedback) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RevokePeerReviewInput, unknown, RevokePeerReviewData>({
    resolver: zodResolver(revokePeerReviewSchema),
    values: { userId: member?.userId ?? "", reason: "" },
  });

  function close() {
    setError(null);
    reset();
    onClose();
  }

  async function onSubmit(values: RevokePeerReviewData) {
    if (!member) return;
    setError(null);
    try {
      const result = await onRevoke(values);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onDone({ type: "success", message: `${PEER_REVIEW_GRANT_MESSAGES.revoked} (${member.fullName})` });
      close();
    } catch {
      setError(PEER_REVIEW_GRANT_MESSAGES.revokeFailed);
    }
  }

  const reasonId = "peer-review-revoke-reason";

  return (
    <AlertDialog
      open={member !== null}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) close();
      }}
    >
      <AlertDialogContent>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Yetki geri alınsın mı?</AlertDialogTitle>
            <AlertDialogDescription>
              {member?.isSelf
                ? "Akran değerlendirme kayıtlarını ve değerlendirici kimliklerini artık göremeyeceksiniz. Yetkiyi size yalnızca başka bir program ekibi üyesi yeniden verebilir."
                : `${member?.fullName ?? ""} artık akran değerlendirme kayıtlarını ve değerlendirici kimliklerini göremeyecek.`}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <Field>
            <FieldLabel htmlFor={reasonId}>Gerekçe (isteğe bağlı)</FieldLabel>
            <Textarea
              id={reasonId}
              maxLength={REVOKE_REASON_MAX_LENGTH}
              disabled={isSubmitting}
              aria-invalid={errors.reason ? true : undefined}
              aria-describedby={errors.reason ? `${reasonId}-error` : `${reasonId}-help`}
              {...register("reason")}
            />
            {errors.reason?.message ? (
              <FieldError id={`${reasonId}-error`}>{errors.reason.message}</FieldError>
            ) : (
              <FieldDescription id={`${reasonId}-help`}>Gerekçe işlem kaydına yazılır.</FieldDescription>
            )}
          </Field>

          {error && <FieldError>{error}</FieldError>}

          <AlertDialogFooter>
            <AlertDialogCancel variant="ghost" disabled={isSubmitting}>
              Vazgeç
            </AlertDialogCancel>
            <AlertDialogAction type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Geri alınıyor…" : "Yetkiyi geri al"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
