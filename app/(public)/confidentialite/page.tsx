import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { EDITOR, PROCESSORS } from "@/lib/legal";

export const metadata: Metadata = { title: "Politique de confidentialité · AluMg", description: "Quelles données AluMg collecte, pourquoi, combien de temps et comment exercer vos droits." };

export default function Confidentialite() {
  const contact = [EDITOR.email && `par e-mail à ${EDITOR.email}`, `par WhatsApp ou téléphone au ${EDITOR.phone}`].filter(Boolean).join(", ou ");
  return (
    <LegalPage title="Politique de confidentialité" updated="26 décembre 2026">
      <p>{EDITOR.name} traite vos données pour faire fonctionner la plateforme de devis de menuiserie aluminium, conformément à la loi malgache n° 2014-038 du 9 janvier 2015 sur la protection des données à caractère personnel. Nous ne vendons aucune donnée et n&apos;affichons aucune publicité.</p>

      <h2>Données collectées</h2>
      <ul>
        <li><strong>Compte</strong> : nom, numéro de téléphone (et numéros supplémentaires), e-mail facultatif, photo de profil, rôle (client ou menuisier). Le mot de passe n&apos;est jamais conservé en clair : seule une empreinte (scrypt) est gardée.</li>
        <li><strong>Activité professionnelle</strong> : profil public du menuisier, réalisations, réglages, tarifs, logo, signature et cachet, devis, encaissements et fiches clients.</li>
        <li><strong>Échanges</strong> : messages, pièces jointes, messages vocaux, demandes de devis, avis et signalements.</li>
        <li><strong>Sécurité</strong> : date des connexions, sessions ouvertes, codes de vérification ; pour les administrateurs, la clé de double authentification et l&apos;empreinte de leurs codes de secours (jamais les codes en clair).</li>
        <li><strong>Mesure d&apos;audience</strong> : une empreinte quotidienne et irréversible de l&apos;adresse IP et du navigateur, pour compter les visiteurs. Elle change chaque jour et ne permet pas de vous suivre d&apos;un jour à l&apos;autre.</li>
        <li><strong>Application AluMg Devis</strong> : vos devis restent dans votre téléphone. Seuls une empreinte de l&apos;identifiant de l&apos;appareil (pour la période d&apos;essai) et, si vous les synchronisez, les devis envoyés à vos clients sont transmis.</li>
      </ul>

      <h2>Pourquoi</h2>
      <ul>
        <li>Créer et sécuriser votre compte, vérifier votre numéro ou votre e-mail.</li>
        <li>Établir, envoyer et suivre les devis entre menuisiers et clients ; permettre leurs échanges.</li>
        <li>Afficher l&apos;annuaire des menuisiers qui ont choisi de publier leur profil.</li>
        <li>Gérer l&apos;abonnement des menuisiers et prévenir les abus (limites de requêtes, signalements, suspensions).</li>
      </ul>

      <h2>Cookies</h2>
      <p>Un seul cookie est utilisé : le cookie de session (alumg_session), indispensable pour rester connecté, valable 30 jours. Aucun cookie publicitaire ni de mesure d&apos;audience : aucun consentement n&apos;est donc demandé. Le navigateur garde aussi vos préférences (langue, thème) et vos brouillons de devis.</p>

      <h2>Qui y a accès</h2>
      <p>Le client et le menuisier d&apos;un même devis ou d&apos;une même conversation, et l&apos;équipe AluMg pour l&apos;assistance et la modération. Nos prestataires techniques traitent les données uniquement pour notre compte :</p>
      <ul>{PROCESSORS.map((p) => <li key={p.name}><strong>{p.name}</strong> : {p.role}{p.place ? ` (${p.place})` : ""}</li>)}</ul>
      <p>Certains de ces prestataires sont situés hors de Madagascar ; les transferts se limitent à ce qui est nécessaire au service.</p>

      <h2>Durée de conservation</h2>
      <ul>
        <li>Compte, profil, devis et messages : tant que le compte existe. Un message éphémère est effacé à l&apos;échéance choisie.</li>
        <li>Sessions : 30 jours au plus. Codes de vérification : quelques minutes. Codes de secours des administrateurs : jusqu&apos;à leur utilisation ou leur remise à zéro.</li>
        <li>Devis et encaissements nécessaires à la comptabilité du menuisier : selon les obligations légales applicables.</li>
      </ul>

      <h2>Vos droits</h2>
      <p>Vous pouvez demander l&apos;accès à vos données, leur rectification, leur suppression ou vous opposer à un traitement, {contact}. Votre nom, votre téléphone et votre photo se modifient directement dans votre compte. Vous pouvez aussi saisir la Commission Malagasy de l&apos;Informatique et des Libertés (CMIL).</p>

      <h2>Sécurité</h2>
      <p>Connexion chiffrée (HTTPS), mots de passe hachés, limitation des tentatives, contrôle de chaque accès, vérification du contenu des fichiers envoyés, double authentification des administrateurs (application d&apos;authentification, codes de secours à usage unique).</p>

      <p>Voir aussi les <Link href="/mentions-legales">mentions légales</Link>.</p>
    </LegalPage>
  );
}
