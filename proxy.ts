import { NextResponse, type NextRequest } from "next/server";
import { HIDDEN, MVP } from "@/lib/mvp";

// Deux rôles : (1) contrôle optimiste des pages — sans cookie de session on renvoie vers la connexion (la vraie vérification, session valide
// en base, se fait dans chaque route d'API) ; (2) défense en profondeur contre le CSRF — une requête d'API qui modifie des données et dont
// l'en-tête Origin désigne un autre site est refusée (en plus du cookie SameSite=Lax).
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
const PRIVATE = ["/fil", "/tableau-de-bord", "/devis", "/realisations", "/profil-public", "/reglages", "/clients", "/fournisseurs", "/modele-devis", "/chantiers", "/espace-client", "/compte", "/messages", "/guide", "/abonnement", "/verification", "/retour-app", "/admin"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/")) {
    const origin = req.headers.get("origin");
    if (!SAFE.has(req.method) && origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "bad_origin" }, { status: 403 });
    return NextResponse.next();
  }

  // Application Android (marqueur AluMgApp/ dans l'identifiant du navigateur) : c'est un outil, pas la vitrine ; l'accueil ouvre l'espace de travail ou la connexion.
  if (pathname === "/" && req.headers.get("user-agent")?.includes("AluMgApp/")) return NextResponse.redirect(new URL(req.cookies.has("alumg_session") ? "/tableau-de-bord" : "/connexion", req.url));
  // Seul le suivi avancé de chantier reste soumis au mode MVP.
  if (MVP && HIDDEN.some((h) => pathname === h || pathname.startsWith(`${h}/`))) return NextResponse.redirect(new URL("/tableau-de-bord", req.url));
  // Sections réservées aux comptes (une par dossier de pages connectées). Tout le reste (vitrine, connexion, adresses inconnues) passe :
  // une adresse inconnue doit donner la page 404, pas une redirection vers la connexion. Une nouvelle section connectée s'ajoute ici.
  if (PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !req.cookies.has("alumg_session")) {
    const url = new URL("/connexion", req.url);
    url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next|.*\\..*).*)"] };
