import { redirect } from "next/navigation";

export default function CompetenciesPage() {
  redirect("/soru-havuzu?yetkinlikler=1");
}
