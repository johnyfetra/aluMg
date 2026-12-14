import type { Metadata } from "next";
import DevisHome from "@/components/marketing/DevisHome";

// Accueil centré sur l'application AluMg Devis. L'ancien accueil de la place de marché (components/marketing/MarketingHome.tsx) est gardé pour la future partie client.
export const metadata: Metadata = { title: "AluMg Devis · Le devis aluminium en deux minutes, même sans internet", description: "Application Android pour menuisiers aluminium à Madagascar : devis chiffré au m² ou au mètre linéaire, PDF imprimable et partagé sur WhatsApp, vue 3D de l'ouvrage, plan de coupe. Gratuite, sans connexion." };
export default function Landing() { return <DevisHome />; }
