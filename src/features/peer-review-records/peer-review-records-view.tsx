// Tekil akran değerlendirme kayıtları ekranı (US 6.3.2, T6.3.2-01, CU-z8r3feba69).
// Sunucu bileşeni: kayıtlar tarayıcıda hesaplanmaz, yalnızca gösterilir.
import { Info, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { selectClassName } from "@/features/inventory-questions/select-class";

import type { EvaluationView, PeriodOption, RateeView } from "./load-peer-review-records";
import { PEER_REVIEW_RECORDS_MESSAGES as M } from "./rules";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

export function PeerReviewRecordsView({
  periods,
  selectedPeriodId,
  ratees,
}: {
  periods: PeriodOption[];
  selectedPeriodId: string;
  ratees: RateeView[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <Field className="w-full max-w-sm">
          <FieldLabel htmlFor="donem">Dönem</FieldLabel>
          <select
            // Adres başka bir dönemle açılınca seçim de değişsin.
            key={selectedPeriodId}
            id="donem"
            name="donem"
            defaultValue={selectedPeriodId}
            className={selectClassName}
          >
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {period.title}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" variant="ghost">
          Göster
        </Button>
      </form>

      <p role="status" className="flex items-start gap-2 text-sm text-[var(--status-info-fg)]">
        <Info className="mt-[0.2em] size-4 shrink-0" aria-hidden="true" />
        <span>
          Bu kayıtlar akran değerlendirmesinde kimin kimi değerlendirdiğini gösterir. Sonuçlar yayımlanmadan da ve
          3&apos;ten az akran olsa da görünür; her görüntüleme kayda geçer. Katılımcılarla paylaşmayın.
        </span>
      </p>

      {ratees.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={M.noRecords}
          description="Akran değerlendirmeleri tamamlandıkça burada değerlendirilen kişiye göre listelenir."
        />
      ) : (
        ratees.map((ratee) => <RateeSection key={ratee.rateeId} ratee={ratee} />)
      )}
    </div>
  );
}

function RateeSection({ ratee }: { ratee: RateeView }) {
  const headingId = `ratee-${ratee.rateeId}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={headingId}>{ratee.rateeName}</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Değerlendiren akran sayısı: <span className="tabular-nums">{ratee.evaluations.length}</span>
        </p>
      </div>
      {ratee.evaluations.map((evaluation) => (
        <EvaluationBlock key={evaluation.assignmentId} rateeName={ratee.rateeName} evaluation={evaluation} />
      ))}
    </section>
  );
}

function EvaluationBlock({ rateeName, evaluation }: { rateeName: string; evaluation: EvaluationView }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-semibold">
        Değerlendiren: {evaluation.raterName}
        {evaluation.completedAt && (
          <span className="font-normal text-[var(--text-secondary)]">
            {" "}
            · Tamamlandı: {dateFormat.format(new Date(evaluation.completedAt))}
          </span>
        )}
      </h3>
      {evaluation.answers.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{M.noAnswers}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableCaption className="sr-only">
              {evaluation.raterName} kişisinin {rateeName} için soru bazındaki yanıtları
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-12 text-right">
                  No
                </TableHead>
                <TableHead scope="col">Soru</TableHead>
                <TableHead scope="col">Yetkinlik</TableHead>
                <TableHead scope="col">Yanıt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {evaluation.answers.map((answer, index) => (
                <TableRow key={`${answer.position ?? "x"}-${index}`}>
                  <TableCell className="text-right tabular-nums">{answer.position ?? "—"}</TableCell>
                  <TableCell className="whitespace-normal">{answer.question}</TableCell>
                  <TableCell>{answer.competency ?? "—"}</TableCell>
                  <TableCell className="whitespace-normal">{answer.answer}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
