import { redirect } from "next/navigation";

export default function CompetencyDetailPage() {
  redirect("/soru-havuzu?yetkinlikler=1");
}
