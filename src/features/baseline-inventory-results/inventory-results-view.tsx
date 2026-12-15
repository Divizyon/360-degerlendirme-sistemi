// Baseline inventory results page (US 2.1.2, T2.1.2-1). Server Component: the
// participant is picked with a plain GET form (?katilimci=<id>), so no data
// is computed in the browser.
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import { selectClassName } from "@/features/question-bank/select-class";

import type { CompetencyResultView, InventoryResultsPage } from "./inventory-results";
import { PARTICIPANT_PARAM } from "./params";

export function InventoryResultsView({ page }: { page: InventoryResultsPage }) {
  if (page.emptyMessage) {
    return (
      <Card>
        <CardContent>
          <p className="text-sm text-muted-foreground">{page.emptyMessage}</p>
        </CardContent>
      </Card>
    );
  }

  const { selected } = page;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Katılımcı seçin</CardTitle>
          <CardDescription>
            Listede başlangıç envanteri aktarılmış katılımcılar var. Sonuçlar katılımcının kendi
            cevaplarından hesaplanır.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {page.participants.length === 0 ? (
            <p className="text-sm text-muted-foreground">Henüz başlangıç envanteri aktarılmış katılımcı yok.</p>
          ) : (
            <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Field className="sm:flex-1">
                <FieldLabel htmlFor="inventory-participant">Katılımcı</FieldLabel>
                <select
                  id="inventory-participant"
                  name={PARTICIPANT_PARAM}
                  defaultValue={selected?.id ?? ""}
                  required
                  className={selectClassName}
                >
                  <option value="" disabled>
                    Seçin
                  </option>
                  {page.participants.map((participant) => (
                    <option key={participant.id} value={participant.id}>
                      {participant.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Button type="submit">Sonuçları göster</Button>
            </form>
          )}
        </CardContent>
      </Card>

      {selected?.status === "noResult" && (
        <Card>
          <CardHeader>
            <CardTitle>{selected.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusMessage variant="info">
              {selected.reason}
            </StatusMessage>
          </CardContent>
        </Card>
      )}

      {selected?.status === "ready" && (
        <section className="flex flex-col gap-4" aria-labelledby="inventory-participant-name">
          <div className="flex flex-col gap-1">
            <h2 id="inventory-participant-name" className="text-lg font-medium">
              {selected.name}
            </h2>
            {/* AC3: source and date of the result. */}
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="info">Kaynak: {selected.sourceLabel}</Badge>
              <span>{selected.dateLabel ? `Kayıt tarihi: ${selected.dateLabel}` : "Kayıt tarihi bilinmiyor"}</span>
            </p>
          </div>

          {selected.groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">Envanter döneminde yetkinliğe bağlı soru yok.</p>
          ) : (
            selected.groups.map((group) => (
              <section key={group.label} className="flex flex-col gap-3">
                <h3 className="font-medium">{group.label}</h3>
                {group.competencies.map((competency) => (
                  <CompetencyCard key={competency.id} competency={competency} />
                ))}
              </section>
            ))
          )}
        </section>
      )}
    </div>
  );
}

function CompetencyCard({ competency }: { competency: CompetencyResultView }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-baseline justify-between gap-2">
          <span>{competency.name}</span>
          {competency.score !== null ? (
            <span className="text-base font-semibold">{competency.score}</span>
          ) : (
            // AC4: no score is never shown as 0.
            <span className="text-sm font-normal text-muted-foreground">{competency.reason}</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2 text-sm">
          {competency.answers.map((answer) => (
            <li key={answer.code} className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                <span className="text-muted-foreground">{answer.code}</span> {answer.body}
              </span>
              {answer.answer !== null ? (
                <span className="font-medium">{answer.answer}</span>
              ) : (
                <span className="text-muted-foreground">{answer.reason ?? "Cevap aşağıda"}</span>
              )}
            </li>
          ))}
        </ul>

        {competency.texts.length > 0 && (
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Açık uçlu cevaplar</span>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {competency.texts.map((text, index) => (
                <li key={index}>{text}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
