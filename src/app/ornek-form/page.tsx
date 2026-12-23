import type { Metadata } from "next";

import { ExampleForm } from "@/features/example-form/example-form";

export const metadata: Metadata = {
  title: "Örnek Form",
};

export default function ExampleFormPage() {
  return (
    <div>
      <ExampleForm />
    </div>
  );
}
