import { redirect } from "next/navigation";

export default function NewCompetencyPage() {
  redirect("/soru-havuzu?yetkinlikler=1");
}
