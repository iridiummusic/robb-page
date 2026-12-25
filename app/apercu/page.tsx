import { redirect } from "next/navigation";

// L'aperçu est devenu la page d'accueil : les anciens liens y mènent.
export default function Apercu() {
  redirect("/");
}
