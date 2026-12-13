import type { Metadata } from "next";

import { ExampleForm } from "@/features/example-form/example-form";

export const metadata: Metadata = {
  title: "Örnek form",
};

export default function ExampleFormPage() {
  return (
    <div className="flex justify-center">
      <ExampleForm />
    </div>
  );
}
