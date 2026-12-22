import { redirect } from "next/navigation";

export default function EditCompetencyPage() {
  redirect("/soru-havuzu?yetkinlikler=1");
}
