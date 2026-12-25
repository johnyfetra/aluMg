import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { EDITOR, PROCESSORS } from "@/lib/legal";

export const metadata: Metadata = { title: "Mentions légales · AluMg", description: "Éditeur, hébergement et contact du site AluMg." };

const rows = (pairs: [string, string][]) => pairs.filter(([, v]) => v).map(([k, v]) => <li key={k}><strong>{k} :</strong> {v}</li>);

export default function MentionsLegales() {
  return (
    <LegalPage title="Mentions légales" updated="25 décembre 2026">
      <h2>Éditeur du site</h2>
      <ul>
        {rows([["Nom", EDITOR.name], ["Forme juridique", EDITOR.legalForm], ["Adresse", EDITOR.address], ["NIF", EDITOR.nif], ["STAT", EDITOR.stat], ["RCS", EDITOR.rcs], ["Directeur de la publication", EDITOR.director], ["E-mail", EDITOR.email], ["Téléphone et WhatsApp", EDITOR.phone]])}
      </ul>
      <h2>Hébergement</h2>
      <ul>{PROCESSORS.slice(0, 2).map((p) => <li key={p.name}><strong>{p.name}</strong> : {p.role}{p.place ? ` (${p.place})` : ""}</li>)}</ul>
      <h2>Contenus publiés par les utilisateurs</h2>
      <p>Les profils, réalisations, devis et messages sont publiés sous la responsabilité de leurs auteurs (menuisiers et clients). AluMg peut retirer un contenu signalé qui est illicite, trompeur ou contraire aux règles de la plateforme, et suspendre le compte concerné.</p>
      <h2>Propriété intellectuelle</h2>
      <p>La marque, le logo, les textes, les illustrations et le logiciel AluMg sont protégés. Toute reproduction sans autorisation est interdite. Les photos et logos déposés par les menuisiers restent leur propriété.</p>
      <h2>Données personnelles</h2>
      <p>Voir la <Link href="/confidentialite">politique de confidentialité</Link>.</p>
    </LegalPage>
  );
}
