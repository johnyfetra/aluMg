import { redirect } from "next/navigation";

// Pour l'instant, seule l'application AluMg Devis est proposée (accueil, section « Télécharger ») ; la page de l'app en ligne (AndroidDownload) reste de côté.
export default function DownloadPage() {
  redirect("/#telecharger");
}
