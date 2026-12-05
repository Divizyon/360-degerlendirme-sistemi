// GEÇİCİ: US-1.5.1 bağlantısı yapılınca silinecek.
"use client";

import { useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EvaluationForm } from "@/features/evaluation-form/components/evaluation-form";
import type { EvaluationQuestion, FormAnswers } from "@/features/evaluation-form/types";

// Made-up sample data: no real people, no database.
const SAMPLE_QUESTIONS: EvaluationQuestion[] = [
  {
    id: "sample-open",
    position: 4,
    question_type: "open_ended",
    body: "Bu sprintte en çok hangi konuda geliştiğini düşünüyorsun?",
    options: [],
  },
  {
    id: "sample-scale",
    position: 1,
    question_type: "scale",
    body: "Ekip içi iletişimde açık ve anlaşılır davranır.",
    options: [],
  },
  {
    id: "sample-choice",
    position: 2,
    question_type: "multiple_choice",
    body: "Görevlerini zamanında teslim eder.",
    options: [
      { id: "sample-choice-1", label: "Her zaman", score: 5, position: 1 },
      { id: "sample-choice-2", label: "Çoğu zaman", score: 4, position: 2 },
      { id: "sample-choice-3", label: "Bazen", score: 3, position: 3 },
      { id: "sample-choice-4", label: "Nadiren", score: 1, position: 4 },
    ],
  },
  {
    id: "sample-true-false",
    position: 3,
    question_type: "true_false",
    body: "Toplantılara hazırlıklı gelir.",
    options: [
      { id: "sample-true", label: "Doğru", score: 5, position: 1 },
      { id: "sample-false", label: "Yanlış", score: 1, position: 2 },
    ],
  },
];

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function EvaluationFormPreview() {
  const [autosaveLog, setAutosaveLog] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<FormAnswers | null>(null);

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle>Değerlendirme formu (önizleme)</CardTitle>
        <CardDescription>
          Örnek verilerle çalışır, hiçbir şey kaydedilmez. Boş göndererek doğrulamayı deneyin.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <EvaluationForm
          questions={SAMPLE_QUESTIONS}
          onAutosave={async (questionId, answer) => {
            await wait(300);
            setAutosaveLog((log) => [`${questionId}: ${JSON.stringify(answer)}`, ...log].slice(0, 5));
          }}
          onSubmit={(answers) => setSubmitted(answers)}
        />
        {autosaveLog.length > 0 && (
          <div className="text-xs text-muted-foreground">
            <p className="font-medium">Son otomatik kayıtlar</p>
            <ul>
              {autosaveLog.map((line, index) => (
                <li key={index} className="font-mono break-all">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        )}
        {submitted && (
          <pre role="status" className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">
            {JSON.stringify(submitted, null, 2)}
          </pre>
        )}
      </CardContent>
    </Card>
  );
}
