// Kişi sayfası görünümü (Sonuçlar → kişi, yalnız program ekibi). Server Component; veri getPersonDetail'den.
// Efe (22 Aralık 2026, revize): kompakt üst kısım, sekmeler "Puanlar | Envanter | Sorular ve cevaplar" (?sekme=) ve
// değerlendirme seçici (?degerlendirme=; varsayılan en son yayımlanan). Puanlar ve Sorular-cevaplar seçili
// değerlendirmeyi gösterir; envanter değerlendirmeden bağımsızdır. Seçimler URL'dedir: geri dönüş ve yenilemede korunur.
import type { PersonDetail } from "./data";
import { answerFilterParams, type AnswerFilters } from "./person-answer-filters";
import { PersonAnswersSection } from "./person-answers-section";
import { PersonHeader } from "./person-header";
import { PersonInventorySection } from "./person-inventory-section";
import { PersonScoresSection } from "./person-scores-section";
import {
  evaluationLabel,
  PERSON_EVALUATION_PARAM,
  PERSON_TAB_PARAM,
  PERSON_TABS,
  personPageHref,
  PERSON_TEAM_PARAM,
  personSprintAverage,
} from "./person-view-state";
import { SegmentTabs } from "./segment-tabs";

const DEFAULT_FILTERS: AnswerFilters = { type: null, competency: null, query: "", kind: null, view: "soru" };

export function PersonDetailView({
  detail,
  sprintId,
  teamId = null,
  filters = DEFAULT_FILTERS,
}: {
  detail: PersonDetail;
  sprintId: number;
  /** Sonuçlar'da seçili ekip (?ekip=); sayfa içi bağlantılarda ve geri bağlantısında korunur (Efe, 22 Ara). */
  teamId?: number | null;
  /** "Sorular ve cevaplar" filtreleri (URL); sekmede gezinirken korunur. */
  filters?: AnswerFilters;
}) {
  const selected = detail.periods.find((p) => p.periodId === detail.selectedPeriodId) ?? null;
  const href = (state: Parameters<typeof personPageHref>[2]) =>
    personPageHref(detail.participantId, sprintId, {
      tab: detail.tab,
      periodId: detail.selectedPeriodId,
      filters: answerFilterParams(filters),
      teamId,
      ...state,
    });
  const answerCompetencies = [
    ...new Set(
      (detail.answers?.relations ?? []).flatMap((r) => r.forms.flatMap((f) => f.answers.map((a) => a.competencyId))),
    ),
  ]
    .flatMap((id) => (id !== null && detail.competencyNames[id] ? [{ id, name: detail.competencyNames[id] }] : []))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const keep: [string, string][] = [
    ["sprint", String(sprintId)],
    ...(teamId !== null ? ([[PERSON_TEAM_PARAM, String(teamId)]] as [string, string][]) : []),
    [PERSON_TAB_PARAM, "yanitlar"],
    ...(detail.selectedPeriodId ? ([[PERSON_EVALUATION_PARAM, detail.selectedPeriodId]] as [string, string][]) : []),
    ...answerFilterParams({ ...filters, competency: null, query: "", kind: null }),
  ];

  return (
    <div className="flex flex-col gap-5">
      <PersonHeader
        name={detail.name}
        subtitle={[...new Set([detail.sprintName, ...detail.periods.map((p) => p.teamName)])].join(" · ")}
        sprintId={sprintId}
        teamId={teamId}
        sprintAverage={personSprintAverage(detail.periods.map((p) => p.scores.overall))}
        levels={detail.levels}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentTabs
          ariaLabel="Kişi sayfası bölümleri"
          current={detail.tab}
          items={PERSON_TABS.map((tab) => ({ id: tab.id, label: tab.label, href: href({ tab: tab.id }) }))}
        />
        {detail.tab !== "envanter" && detail.periods.length > 1 && (
          <SegmentTabs
            ariaLabel="Değerlendirme"
            size="sm"
            current={detail.selectedPeriodId ?? ""}
            items={detail.periods.map((period) => ({
              id: period.periodId,
              label: evaluationLabel(period.title, period.teamName),
              href: href({ periodId: period.periodId }),
            }))}
          />
        )}
      </div>

      {detail.tab === "puanlar" &&
        (selected ? (
          <PersonScoresSection period={selected} levels={detail.levels} participantId={detail.participantId} />
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">Bu sprintte yayımlanmış değerlendirmesi yok.</p>
        ))}
      {detail.tab === "envanter" && <PersonInventorySection inventory={detail.inventory ?? null} />}
      {detail.tab === "yanitlar" && (
        <PersonAnswersSection
          answers={detail.answers ?? null}
          filters={filters}
          competencies={answerCompetencies}
          hrefWith={(change) => href({ tab: "yanitlar", filters: answerFilterParams({ ...filters, ...change }) })}
          keep={keep}
        />
      )}
    </div>
  );
}
