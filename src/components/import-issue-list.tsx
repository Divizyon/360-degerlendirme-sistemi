"use client";

// Shared import issue list (US 2.4.2, T2.4.2-2): summary, table and CSV download.
// Every import screen shows its issues with this component. The data is
// prepared on the server with toIssueListData; the CSV is built there too.
// The look is the shadcn default until the design rules are decided.
import { Button } from "@/components/ui/button";
import type { ImportIssueListData, ImportIssueSummary } from "@/lib/import/issue-view";

const SUMMARY_LABELS: [keyof ImportIssueSummary, string][] = [
  ["failedRows", "Aktarılmayan satır"],
  ["unmatchedRows", "Eşleşmeyen (elle eşleştirilebilir)"],
  ["invalidRows", "Geçersiz (dosyada düzeltilmeli)"],
  ["missingRequired", "Eksik zorunlu alan"],
  ["missingOptional", "Boş isteğe bağlı alan"],
  ["skippedRows", "Atlanan satır"],
];

type ImportIssueListProps = {
  data: ImportIssueListData;
  /** Name of the downloaded file, e.g. "envanter-sorunlari.csv". */
  fileName: string;
};

export function ImportIssueList({ data, fileName }: ImportIssueListProps) {
  if (data.totalCount === 0) return null;

  const counts = SUMMARY_LABELS.filter(([key]) => data.summary[key] > 0);

  return (
    <section className="flex flex-col gap-3" aria-label="Aktarım sorunları">
      {counts.length > 0 && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          {counts.map(([key, label]) => (
            <div key={key} className="flex justify-between gap-2">
              <dt>{label}</dt>
              <dd className="font-medium tabular-nums">{data.summary[key]}</dd>
            </div>
          ))}
        </dl>
      )}

      {data.totalCount > data.rows.length && (
        <p className="text-sm text-muted-foreground">
          {data.totalCount} sorunun ilk {data.rows.length} tanesi gösteriliyor; tamamı indirilen listede.
        </p>
      )}

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className="py-1 pr-2 font-medium">Satır</th>
            <th scope="col" className="py-1 pr-2 font-medium">Sütun</th>
            <th scope="col" className="py-1 pr-2 font-medium">Tür</th>
            <th scope="col" className="py-1 font-medium">Neden</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, index) => (
            <tr key={index} className="border-b last:border-0">
              <td className="py-1 pr-2 tabular-nums">{row.rowNumber ?? "Dosya"}</td>
              <td className="py-1 pr-2">{row.column ?? "-"}</td>
              <td className={row.severity === "error" ? "py-1 pr-2 text-destructive" : "py-1 pr-2"}>
                {row.kind}
              </td>
              <td className="py-1">{row.message}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {data.csv !== null && <IssuesDownload csv={data.csv} fileName={fileName} />}
    </section>
  );
}

function IssuesDownload({ csv, fileName }: { csv: string; fileName: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="self-start"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
      }}
    >
      Sorun listesini indir
    </Button>
  );
}
