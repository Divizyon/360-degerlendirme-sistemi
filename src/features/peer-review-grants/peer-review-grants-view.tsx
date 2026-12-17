"use client";

// Akran inceleme yetkisi ekranı (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
// Kendine yetki verme düğmesi gösterilmez (AC6, arayüz tarafı); sunucu ve veritabanı ayrıca reddeder.
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Users, XCircle } from "lucide-react";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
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

// Küçük buton görünür boyunu korur, tıklanabilir alan 44px olur (design-rules §5, Dokunma hedefi).
const SMALL_TOUCH_TARGET = "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2";

export function PeerReviewGrantsView({ data, onGrant, onRevoke }: PeerReviewGrantsViewProps) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [grantTarget, setGrantTarget] = useState<PeerReviewMemberRow | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<PeerReviewMemberRow | null>(null);

  return (
    <div className="flex flex-col gap-8">
      {feedback && <FeedbackMessage feedback={feedback} />}

      <section aria-labelledby="peer-review-members" className="flex flex-col gap-3">
        <h2 id="peer-review-members">Program ekibi</h2>
        {data.members.length === 0 ? (
          <EmptyState
            icon={<Users />}
            titleAs="h3"
            title="Program ekibi üyesi yok"
            description="Yetki verilebilecek program ekibi üyesi bulunamadı."
          />
        ) : (
          <Table>
            <TableCaption className="sr-only">Program ekibi üyeleri ve akran inceleme yetkileri</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Ad soyad</TableHead>
                <TableHead scope="col">Durum</TableHead>
                <TableHead scope="col">Yetkiyi veren</TableHead>
                <TableHead scope="col">Verilme tarihi</TableHead>
                <TableHead scope="col">
                  <span className="sr-only">İşlem</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.members.map((member) => (
                <TableRow key={member.userId}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">
                        {member.fullName}
                        {member.isSelf && <span className="font-normal text-[var(--text-secondary)]"> (siz)</span>}
                      </span>
                      {!member.isProgramTeam && (
                        <span className="text-sm text-[var(--text-secondary)]">Artık program ekibinde değil</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {member.activeGrant ? (
                      <Badge variant="success">Yetkili</Badge>
                    ) : (
                      <Badge variant="neutral">Yetki yok</Badge>
                    )}
                  </TableCell>
                  <TableCell>{member.activeGrant?.grantedByName ?? "—"}</TableCell>
                  <TableCell>
                    {member.activeGrant ? (
                      <time dateTime={member.activeGrant.grantedAt}>
                        {formatDateTime(member.activeGrant.grantedAt)}
                      </time>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right">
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
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section aria-labelledby="peer-review-history" className="flex flex-col gap-3">
        <h2 id="peer-review-history">Geri alınan yetkiler</h2>
        {data.history.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Henüz geri alınan yetki yok.</p>
        ) : (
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
        )}
      </section>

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
    return <span className="text-sm text-[var(--text-secondary)]">Kendinize yetki veremezsiniz</span>;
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
  const isError = feedback.type === "error";
  const Icon = isError ? XCircle : CheckCircle2;
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`inline-flex items-center gap-2 text-base ${
        isError ? "text-[var(--status-error-fg)]" : "text-[var(--status-success-fg)]"
      }`}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span>{feedback.message}</span>
    </p>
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
