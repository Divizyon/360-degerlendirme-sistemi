// GEÇİCİ: US-1.5.1 bağlantısı yapılınca silinecek.
import type { Metadata } from "next";

import { EvaluationFormPreview } from "./preview";

export const metadata: Metadata = {
  title: "Değerlendirme formu önizleme",
};

export default function EvaluationFormPreviewPage() {
  return (
    <div className="flex justify-center">
      <EvaluationFormPreview />
    </div>
  );
}
