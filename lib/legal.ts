import { SUPPORT_PHONE_DISPLAY } from "./support";

// Identité de l'éditeur, affichée dans les mentions légales et la politique de confidentialité.
// shortcut: champs laissés vides = non affichés ; à remplir par l'éditeur avant l'ouverture au public (raison sociale, NIF, STAT, adresse, responsable, e-mail).
export const EDITOR = {
  name: "AluMg",
  legalForm: "", // ex. « SARLU au capital de … Ar »
  nif: "",
  stat: "",
  rcs: "",
  address: "",
  director: "", // directeur de la publication
  email: "",
  phone: SUPPORT_PHONE_DISPLAY,
};

// Prestataires qui traitent des données pour le compte d'AluMg.
export const PROCESSORS = [
  { name: "Vercel Inc.", role: "hébergement du site et de l'API", place: "440 N Barranca Ave #4133, Covina, CA 91723, États-Unis" },
  { name: "Supabase", role: "base de données (comptes, devis, messages)", place: "" },
  { name: "Twilio", role: "envoi des SMS et appels de vérification", place: "États-Unis" },
  { name: "Resend", role: "envoi des e-mails (vérification, notifications)", place: "États-Unis" },
] as const;
