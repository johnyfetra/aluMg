import { z } from "zod";
import { dataImage } from "./image-schema";
import { profileSystemSchema, type ProfileSystem, systemRulesSchema } from "./systems";
import type { Messages } from "./messages/fr";

type Label = keyof Messages;

// ---------- Catalogues d'options (source unique : formulaire, calcul, PDF, validation) ----------
export const CATEGORIES = ["fenetre", "porte", "volet", "garde-corps", "cloison", "mur-rideau"] as const;
export const OPENINGS = ["coulissant", "ouvrant", "oscillo", "soufflet", "jalousie", "fixe"] as const;
export const GUARDS = ["barreaudage", "verre"] as const;
export const RANGES = ["europeen", "asiatique"] as const;
export const SHUTTERS = ["roulant", "rideau"] as const;
export const CONTROLS = ["manuel", "motorise"] as const;
// Options des volets : coffre, lames (roulant : largeur ; rideau métallique : type de tablier) et moustiquaire intégrée.
export const BOXES = ["apparent", "encastre", "tunnel"] as const;
export const SLATS_ROULANT = ["39", "42", "55"] as const;
export const SLATS_RIDEAU = ["pleine", "perforee", "grille"] as const;
export type Box = (typeof BOXES)[number];
export type Slat = (typeof SLATS_ROULANT)[number] | (typeof SLATS_RIDEAU)[number];
// Pas des lames (mm) : nombre de lames d'un roulant = hauteur / pas.
export const SLAT_PITCH: Record<(typeof SLATS_ROULANT)[number], number> = { "39": 37, "42": 40, "55": 53 };
// Séparateur (traverse) d'une porte vitrée : son axe est au milieu de la hauteur du vantail.
export const TRAVERSE_TOP = 0.5;
// Position du séparateur d'un vantail : choisie par le menuisier, sinon à mi-hauteur pour une traverse et à 60 % pour une demi-vitrée (vitrage en haut).
export const splitOf = (l: { infill: (typeof INFILLS)[number]; splitAt?: number }) => l.splitAt ?? (l.infill === "semi" ? 0.6 : TRAVERSE_TOP);
export const INFILLS = ["vitree", "traverse", "semi", "pleine"] as const; // traverse : deux vitrages séparés par une traverse intermédiaire (porte vitrée courante)
export const EXTRAS = ["moustiquaire", "grille"] as const;
export const THICKNESSES = ["4", "5", "6", "8", "10", "4/12/4", "6/12/6"] as const;
export const PATTERNS = ["none", "granite", "martele", "cathedrale", "cannele"] as const;
// requested : demandé par un client ; draft : en préparation ; sent : devis reçu par le client ; negotiation : le client demande une modification
export const STATUSES = ["requested", "draft", "sent", "negotiation", "accepted", "in_progress", "completed", "rejected"] as const;
// Constantes partagées par le navigateur et le serveur : ne jamais les définir dans un module qui touche à la base de données.
export const SPECIALTIES = ["fenetres", "portes", "volets", "garde-corps", "cloisons", "vitrerie", "veranda", "baies", "vitrines", "portails", "renovation", "sur-mesure"] as const;
export type Specialty = (typeof SPECIALTIES)[number];
// Motif de refus donné par le client : sert au menuisier à comprendre pourquoi il perd un devis (jamais montré aux autres clients).
export const LOSS_REASONS = ["price", "delay", "competitor", "changed_mind", "other"] as const;
export type LossReason = (typeof LOSS_REASONS)[number];
// Objet d'une demande de modification du client : le prix, le détail des ouvrages, ou une question (plus d'informations).
export const CHANGE_TOPICS = ["price", "details", "info"] as const;
export type ChangeTopic = (typeof CHANGE_TOPICS)[number];
// Avis du client sur un ouvrage du devis : validé (avec un avis facultatif), demande précise (objet + texte) ou mis en attente.
export const LINE_STATES = ["approved", "request", "hold"] as const; // hold : mis en attente (suspendu) par le client, hors du chantier tant qu'il n'est pas réactivé
export const lineReviewSchema = z.object({ state: z.enum(LINE_STATES), topic: z.enum(CHANGE_TOPICS).optional(), message: z.string().max(1000).default(""), at: z.string().max(40) });
export type LineReview = z.infer<typeof lineReviewSchema>;
export const CLOSE_REASONS = [...LOSS_REASONS, "declined"] as const; // « declined » : le menuisier a lui-même écarté la demande, ce n'est pas un devis perdu
export const REPORT_REASONS = ["quality", "no_response", "price", "behavior", "fraud", "other"] as const;
export const ROLES = ["client", "menuisier", "admin"] as const;
export type Role = (typeof ROLES)[number];
// Actions inscrites au journal de l'administration (admin_audit.action) ; libellés « admin.act.* ».
export const AUDIT_ACTIONS = ["create", "reset", "suspend", "reactivate", "role", "delete", "badge_on", "badge_off", "social_add", "social_edit", "social_delete", "payment_confirm", "payment_reject", "licence_on", "licence_off", "mfa_on", "mfa_backup"] as const;
// Réseaux sociaux de la plateforme, gérés par l'administration et affichés dans le pied de page du site.
export const SOCIAL_NETWORKS = ["facebook", "instagram", "tiktok", "youtube", "whatsapp", "linkedin", "x"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

// Abonnement des menuisiers, payé par transfert mobile money : le menuisier déclare le code reçu, l'équipe vérifie la réception puis confirme.
export const PAY_OPERATORS = ["mvola", "orange", "airtel"] as const;
export type PayOperator = (typeof PAY_OPERATORS)[number];
export const PAY_STATUSES = ["pending", "confirmed", "rejected"] as const;
export type PayStatus = (typeof PAY_STATUSES)[number];
export const PAY_MONTHS = [1, 3, 6, 12] as const;

// Encaissements d'un devis accepté (acompte, solde…) : saisis par le menuisier, ils donnent le reste à payer et la facture.
export const RECEIPT_METHODS = ["especes", "mvola", "orange", "airtel", "virement", "cheque"] as const;
export type ReceiptMethod = (typeof RECEIPT_METHODS)[number];
export const receiptSchema = z.object({
  amount: z.number().int().min(1).max(1e11),
  method: z.enum(RECEIPT_METHODS),
  reference: z.string().trim().max(80).default(""),
  paidOn: z.iso.date(), // AAAA-MM-JJ, date réelle (pas de 2026-13-45)
  note: z.string().trim().max(200).default(""),
});
export type ReceiptInput = z.infer<typeof receiptSchema>;
export type Receipt = ReceiptInput & { id: string };
// Facture d'un devis : même suite que le devis (DV-2026-0012 → FA-2026-0012), une facture par devis.
export const invoiceNumber = (quoteNumber: string) => quoteNumber.replace(/^DV-/, "FA-");

// Retours des utilisateurs sur l'application : un problème, une idée de fonction, une remarque. Le statut suit le traitement par l'équipe.
export const MAX_EXTRA_PHONES = 4; // numéros supplémentaires d'un compte (avec le principal : 5 au plus)

export const FEEDBACK_KINDS = ["bug", "idea", "remark"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_MESSAGE_MIN = 10; // « ça ne marche pas » ne dit rien : on demande une phrase
export const FEEDBACK_MESSAGE_MAX = 2000;
export const FEEDBACK_STATUSES = ["new", "seen", "done"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export type Category = (typeof CATEGORIES)[number];
export type Opening = (typeof OPENINGS)[number];
export type Status = (typeof STATUSES)[number];

// Que devient une modification faite par le menuisier, selon l'état du devis ? (source unique : serveur, éditeur, documentation)
//  free      brouillon ou demande : rien n'a été montré au client, on modifie librement
//  negotiate le client a demandé une modification : on ajuste puis on renvoie
//  revise    envoyé, sans réponse : chaque modification est une nouvelle révision, le client est prévenu
//  reopen    refusé : on adapte le devis à la raison du client puis on le renvoie
//  reconfirm accepté, chantier pas commencé : modifier annule l'acceptation (statut « envoyé »), le client doit valider la nouvelle version
//  amend     chantier en cours : avenant, nouvelle révision notifiée au client, statut inchangé
//  locked    chantier terminé : figé (on en crée une nouvelle version)
// Un devis sans compte client n'a personne à prévenir : modifiable librement tant que le chantier n'est pas terminé.
export type EditMode = "free" | "negotiate" | "revise" | "reopen" | "reconfirm" | "amend" | "locked";
export const editMode = (status: Status, linked: boolean): EditMode => {
  if (!linked) return status === "completed" ? "locked" : "free";
  switch (status) {
    case "requested":
    case "draft": return "free";
    case "negotiation": return "negotiate";
    case "sent": return "revise";
    case "rejected": return "reopen";
    case "accepted": return "reconfirm";
    case "in_progress": return "amend";
    default: return "locked";
  }
};

// Types d'ouvrage tels que les ateliers les vendent : le naco et le rideau métallique sont des produits à part entière, pas une option cachée d'une fenêtre ou d'un volet.
// Chacun s'appuie sur une catégorie du calcul (fenêtre, porte, volet…) ; le type affiché se déduit de l'ouvrage, il n'est pas stocké.
export const WORK_TYPES = ["fenetre", "naco", "porte", "roulant", "rideau", "garde-corps", "cloison", "mur-rideau"] as const;
export type WorkType = (typeof WORK_TYPES)[number];
export const workType = (l: Pick<Line, "category" | "opening" | "shutter">): WorkType =>
  l.category === "volet" ? (l.shutter === "rideau" ? "rideau" : "roulant") : l.category === "fenetre" && l.opening === "jalousie" ? "naco" : l.category;
export const workPatch = (type: WorkType, l: Pick<Line, "category" | "opening">): Partial<Line> => {
  switch (type) {
    case "naco": return { category: "fenetre", opening: "jalousie" };
    case "fenetre": return { category: "fenetre", opening: l.category === "fenetre" && l.opening !== "jalousie" ? l.opening : "coulissant" };
    case "roulant": return { category: "volet", shutter: "roulant" };
    case "rideau": return { category: "volet", shutter: "rideau" };
    case "mur-rideau": return { category: "mur-rideau", glassType: "reflechissant", thickness: "5", pattern: "none" }; // façade : antélio bleu (FDC le vend en 5 mm)
    default: return { category: type };
  }
};
// Tailles standard (mm). Portes battantes : 2,10 m de haut, 70 et 80 cm pour une chambre, une salle de bain ou un WC, 90 et 100 cm pour l'entrée (norme courante, relevée chez les ateliers d'Antananarivo).
// Fenêtres : tailles courantes, à faire valider par des menuisiers. La saisie sur mesure reste toujours possible.
export type StdSize = { w: number; h: number; leaves?: number };
const WINDOW_SIZES: readonly StdSize[] = [[600, 600], [800, 1000], [1000, 1000], [1200, 1000], [1200, 1200], [1500, 1200]].map(([w, h]) => ({ w, h }));
// Porte battante : un vantail (70 à 100 cm) ou deux battants (140 à 200 cm). Porte coulissante / baie : de 2 à 4 vantaux selon la largeur (tailles courantes, à faire valider par des menuisiers).
const DOOR_SIZES: readonly StdSize[] = [
  ...[700, 800, 900, 1000].map((w) => ({ w, h: 2100, leaves: 1 })),
  ...[1400, 1600, 1800, 2000].map((w) => ({ w, h: 2100, leaves: 2 })),
];
const SLIDING_DOOR_SIZES: readonly StdSize[] = [[1500, 2], [1800, 2], [2000, 2], [2400, 3], [3000, 3], [3600, 4]].map(([w, leaves]) => ({ w, h: 2100, leaves }));
// Volet roulant : baies de fenêtre et de porte-fenêtre courantes (à faire valider par des menuisiers).
const SHUTTER_SIZES: readonly StdSize[] = [[1000, 1200], [1200, 1200], [1500, 1500], [1800, 2200], [2400, 2200]].map(([w, h]) => ({ w, h }));
export const standardSizes = (l: Pick<Line, "category" | "opening">): readonly StdSize[] =>
  l.category === "fenetre" ? WINDOW_SIZES : l.category === "porte" ? (l.opening === "ouvrant" ? DOOR_SIZES : l.opening === "coulissant" ? SLIDING_DOOR_SIZES : []) : l.category === "volet" ? SHUTTER_SIZES : [];
// Séries de profilé courantes à Madagascar (fournisseur FDC et ateliers) : suggestions, la saisie reste libre.
export const SERIES_HINTS: Record<"coulissant" | "ouvrant", readonly string[]> = { coulissant: ["B65", "K56", "K56 Max"], ouvrant: ["T55", "T55 Max"] };

// Ouvertures valides mais plus proposées dans l'éditeur : inconnues du marché malgache (aucun atelier, ni le fournisseur FDC, n'en parle). Elles restent valides pour relire les anciens devis.
export const HIDDEN_OPENINGS: readonly Opening[] = ["oscillo"];
// Ouvertures proposées par catégorie (« jalousie » = naco, fenêtre à lames de verre).
export const OPENINGS_BY_CATEGORY: Record<Category, readonly Opening[]> = {
  fenetre: ["coulissant", "ouvrant", "oscillo", "soufflet", "jalousie", "fixe"],
  porte: ["coulissant", "ouvrant"],
  volet: [],
  "garde-corps": [],
  cloison: [],
  "mur-rideau": [],
};

// Nombre de vantaux : quelques valeurs rapides, mais tout entier entre min et max est accepté.
type Spec = { presets: readonly number[]; min: number; max: number };
const LEAVES_SPEC: Record<Opening, Spec> = {
  coulissant: { presets: [2, 3, 4], min: 2, max: 8 },
  ouvrant: { presets: [1, 2], min: 1, max: 6 },
  oscillo: { presets: [1, 2], min: 1, max: 4 },
  soufflet: { presets: [1, 2], min: 1, max: 4 },
  jalousie: { presets: [1], min: 1, max: 1 },
  fixe: { presets: [1], min: 1, max: 1 },
};
const PANELS_SPEC: Spec = { presets: [2, 3, 4, 5], min: 1, max: 10 };
// Mur-rideau : une grille de montants (verticaux) et de traverses (horizontales) ; leaves = nombre de trames en largeur, rows = en hauteur.
// VEC : verre extérieur collé (silicone structurel), la grille alu reste à l'intérieur et la façade est tout verre ; capot : verre pressé par un serreur, capot visible dehors.
export const CW_SYSTEMS = ["vec", "capot"] as const;
export type CwSystem = (typeof CW_SYSTEMS)[number];
export const CW_ROWS_SPEC: Spec = { presets: [1, 2, 3], min: 1, max: 10 };
export const CW_SPAN = 1200; // entraxe courant des montants (mm) : au-delà, le verre et les montants travaillent trop au vent
export const CW_STOREY = 1500; // hauteur courante d'une trame (mm)
export const CW_MAX = 15000; // façade la plus grande d'un seul ouvrage (mm) ; au-delà de 6 m, les montants sont raboutés
export const leavesSpec = (l: { category: Category; opening: Opening }): Spec | null =>
  l.category === "cloison" || l.category === "mur-rideau" ? PANELS_SPEC : l.category === "fenetre" || l.category === "porte" ? LEAVES_SPEC[l.opening] : null;

// ---------- Configuration des vantaux ----------
// Chaque vantail a un mode : F = fixe, L / R = coulisse vers la gauche / la droite (coulissant) ou charnières à gauche / à droite (battant),
// B = double sens (va-et-vient : la porte s'ouvre dans les deux sens, réservé aux portes battantes).
export const LEAF_MODES = ["F", "L", "R", "B"] as const;
export type LeafMode = (typeof LEAF_MODES)[number];
// Raccourcis : côté d'ouverture. « both » (coulissant) : tous les vantaux coulissent, ceux d'une paire l'un vers l'autre, chacun de moitié ;
// c'est le réglage par défaut d'un coulissant (demande des menuisiers : pas de partie fixe sauf choix explicite).
export const DIRECTIONS = ["left", "right", "both"] as const;
export type Direction = (typeof DIRECTIONS)[number];

type Cfg = { opening: Opening; leaves: number; direction?: Direction; leafCfg?: LeafMode[] };

export function presetModes(l: Pick<Cfg, "opening" | "leaves">, d: Direction = l.opening === "coulissant" ? "both" : "left"): LeafMode[] {
  const n = l.leaves;
  return Array.from({ length: n }, (_, i): LeafMode => {
    if (l.opening === "fixe") return "F";
    if (l.opening === "soufflet") return "L"; // un soufflet pivote par le haut : pas de côté
    if (l.opening === "coulissant") return d === "left" ? (i % 2 ? "L" : "F") : d === "right" ? (i % 2 || i + 1 >= n ? "F" : "R") : i % 2 ? "L" : i + 1 < n ? "R" : n > 1 ? "L" : "F";
    return n === 1 ? (d === "right" ? "R" : "L") : i < n / 2 ? "L" : "R";
  });
}
// Modes effectifs : ceux saisis par le menuisier s'ils sont complets, sinon le raccourci de sens d'ouverture.
export const leafModes = (l: Cfg): LeafMode[] => (l.leafCfg?.length === l.leaves ? l.leafCfg : presetModes(l, l.direction));

// Comportement de chaque vantail. Source unique : le schéma (flèches, charnières, repères) et la vue 3D (animation) la lisent.
// slide : -1 glisse à gauche, 1 à droite, 0 immobile. travel : course en pas de vantail, jusqu'au bout du dormant (chaque vantail a son rail : il passe devant ou derrière les autres).
// front : rail avant (les rails alternent). hingeLeft : charnières à gauche. fixed : vantail dormant, sans mouvement.
export function leafMotion(l: Cfg) {
  const modes = leafModes(l);
  const n = l.leaves;
  const sliding = l.opening === "coulissant";
  const slide = modes.map((m, i) => (!sliding ? 0 : m === "L" && i > 0 ? -1 : m === "R" && i < n - 1 ? 1 : 0));
  return modes.map((m, i) => ({
    slide: slide[i],
    travel: slide[i] === -1 ? i : slide[i] === 1 ? n - 1 - i : 0,
    front: i % 2 === 1,
    hingeLeft: m !== "R",
    both: m === "B",
    fixed: l.opening === "fixe" || (sliding ? slide[i] === 0 : m === "F"),
  }));
}

// Repères professionnels : V1, V2… pour les vantaux mobiles, F1, F2… pour les parties fixes (de gauche à droite) ; P1… pour les panneaux de cloison.
export function leafMarks(l: Cfg & { category: Category }): string[] {
  if (l.category === "cloison" || l.category === "mur-rideau") return Array.from({ length: l.leaves }, (_, i) => `P${i + 1}`);
  let v = 0;
  let f = 0;
  return leafMotion(l).map((m) => (m.fixed ? `F${++f}` : `V${++v}`));
}

const MARK: Record<Category, string> = { fenetre: "F", porte: "P", volet: "VR", "garde-corps": "GC", cloison: "CL", "mur-rideau": "MR" };
// Repère d'ouvrage : lettre de catégorie + rang dans la catégorie (F-01, P-02…).
export function lineMarks(lines: readonly { category: Category }[]): string[] {
  const seen: Partial<Record<Category, number>> = {};
  return lines.map((l) => `${MARK[l.category]}-${String((seen[l.category] = (seen[l.category] ?? 0) + 1)).padStart(2, "0")}`);
}

// Un ouvrage a des vantaux configurables s'il s'ouvre (fenêtre ou porte, sauf fixe).
export const hasLeafConfig = (l: { category: Category; opening: Opening }) => (l.category === "fenetre" || l.category === "porte") && l.opening !== "fixe" && l.opening !== "jalousie";

export const FINISHES = [
  { id: "blanc", group: "laque", hex: "#f5f5f2", label: "finish.blanc" },
  { id: "noir", group: "laque", hex: "#1c1c1c", label: "finish.noir" },
  { id: "anthracite", group: "laque", hex: "#41454a", label: "finish.anthracite" },
  { id: "bronze", group: "laque", hex: "#6b4f3a", label: "finish.bronze" },
  { id: "marron", group: "laque", hex: "#4a2f23", label: "finish.marron" },
  { id: "naturel", group: "anodise", hex: "#c4c7cc", label: "finish.naturel" },
  { id: "champagne", group: "anodise", hex: "#d6c3a0", label: "finish.champagne" },
  { id: "chene-dore", group: "fauxbois", hex: "#b9854a", label: "finish.chene-dore" },
  { id: "chene-clair", group: "fauxbois", hex: "#d2a56b", label: "finish.chene-clair" },
  { id: "noyer", group: "fauxbois", hex: "#6e4528", label: "finish.noyer" },
  { id: "acajou", group: "fauxbois", hex: "#7a3321", label: "finish.acajou" },
  { id: "teck", group: "fauxbois", hex: "#a46a38", label: "finish.teck" },
  { id: "cerisier", group: "fauxbois", hex: "#8b4527", label: "finish.cerisier" },
  { id: "chene-fonce", group: "fauxbois", hex: "#6a4a2e", label: "finish.chene-fonce" },
  { id: "chene-gris", group: "fauxbois", hex: "#9b917f", label: "finish.chene-gris" },
  { id: "wenge", group: "fauxbois", hex: "#3d2b24", label: "finish.wenge" },
] as const satisfies readonly { id: string; group: string; hex: string; label: Label }[];
export type FinishId = (typeof FINISHES)[number]["id"];
export const FINISH_IDS = FINISHES.map((f) => f.id) as [FinishId, ...FinishId[]];
export const FINISH_GROUPS = [
  ["laque", "finish.group.laque"],
  ["anodise", "finish.group.anodise"],
  ["fauxbois", "finish.group.fauxbois"],
] as const satisfies readonly (readonly [string, Label])[];

export const GLASSES = [
  { id: "clair", label: "glass.clair" },
  { id: "teinte-bronze", label: "glass.teinte-bronze" },
  { id: "teinte-gris", label: "glass.teinte-gris" },
  { id: "teinte-vert", label: "glass.teinte-vert" },
  { id: "reflechissant", label: "glass.reflechissant" },
  { id: "feuillete", label: "glass.feuillete" },
  { id: "trempe", label: "glass.trempe" },
  { id: "depoli", label: "glass.depoli" },
] as const satisfies readonly { id: string; label: Label }[];
export type GlassId = (typeof GLASSES)[number]["id"];
export const GLASS_IDS = GLASSES.map((g) => g.id) as [GlassId, ...GlassId[]];
// Le motif n'a pas de sens sur un verre déjà traité (miroir, feuilleté, dépoli).
export const PATTERN_GLASSES: readonly GlassId[] = ["clair", "teinte-bronze", "teinte-gris", "teinte-vert", "trempe"];
// Verres et épaisseurs sans trace sur le marché malgache (fournisseur FDC-Madagascar : claire 3 à 12 mm, miroir, cathédrale, antélio, stadip ;
// ateliers : teintée, trempé) : plus proposés dans l'éditeur, toujours valides pour relire les anciens devis.
export const HIDDEN_GLASSES: readonly GlassId[] = ["teinte-vert", "depoli"];
export const HIDDEN_THICKNESSES: readonly (typeof THICKNESSES)[number][] = ["4/12/4", "6/12/6"];
// Verres proposés pour un ouvrage : un mur-rideau commence par l'antélio bleu, le verre des façades.
export function glassChoices(cat: Category, current: GlassId) {
  const list = GLASSES.filter((g) => !HIDDEN_GLASSES.includes(g.id) || g.id === current);
  return cat === "mur-rideau" ? [...list.filter((g) => g.id === "reflechissant"), ...list.filter((g) => g.id !== "reflechissant")] : list;
}

// ---------- Validation (frontière de confiance : le serveur ne croit jamais le client) ----------
const text = (max: number) => z.string().max(max);

export const lineSchema = z.object({
  id: z.string().min(1).max(64),
  category: z.enum(CATEGORIES),
  opening: z.enum(OPENINGS),
  leaves: z.number().int().min(1).max(10), // 10 = maximum de panneaux d'une cloison ou de trames en largeur d'un mur-rideau
  rows: z.number().int().min(1).max(10).optional(), // mur-rideau : nombre de trames en hauteur (traverses intermédiaires = rows - 1)
  cwSystem: z.enum(CW_SYSTEMS).optional(), // mur-rideau : VEC (défaut) ou à capot
  cwColW: z.array(z.number().int().min(100).max(6000)).max(10).optional(), // mur-rideau : largeur de chaque trame, de gauche à droite (mm) ; absent : trames égales
  cwRowH: z.array(z.number().int().min(100).max(6000)).max(10).optional(), // mur-rideau : hauteur de chaque trame, de haut en bas (mm) ; absent : trames égales
  cwVents: z.array(z.number().int().min(0).max(99)).max(100).optional(), // mur-rideau : trames ouvrantes à soufflet (rang × colonnes + colonne, depuis le haut à gauche)
  guard: z.enum(GUARDS).default("barreaudage"),
  direction: z.enum(DIRECTIONS).optional(),
  leafCfg: z.array(z.enum(LEAF_MODES)).max(10).optional(),
  shutter: z.enum(SHUTTERS),
  control: z.enum(CONTROLS),
  box: z.enum(BOXES).optional(),
  slat: z.enum([...SLATS_ROULANT, ...SLATS_RIDEAU]).optional(),
  net: z.boolean().optional(), // moustiquaire intégrée (volet)
  range: z.enum(RANGES),
  finish: z.enum(FINISH_IDS),
  infill: z.enum(INFILLS),
  glassType: z.enum(GLASS_IDS),
  thickness: z.enum(THICKNESSES),
  pattern: z.enum(PATTERNS),
  extras: z.array(z.enum(EXTRAS)).max(EXTRAS.length),
  width: z.number().min(200).max(CW_MAX), // 6 m au plus, sauf un mur-rideau (voir la vérification sous le schéma)
  height: z.number().min(200).max(CW_MAX),
  qty: z.number().int().min(1).max(999),
  room: text(60).optional(), // où l'ouvrage se pose (« Chambre 1, façade sud »)
  note: text(300).optional(), // remarque libre sur l'ouvrage (visible du client)
  battement: z.boolean().optional(), // battement central entre deux vantaux battants : posé seulement si le menuisier le choisit
  splitAt: z.number().min(0.25).max(0.75).optional(), // position du séparateur (traverse) en fraction de la hauteur du vantail depuis le haut ; absent : milieu (traverse) ou 60 % (demi-vitrée)
  sys: systemRulesSchema.optional(), // gamme du menuisier choisie pour l'ouvrage (copie de ses règles de débit, voir lib/systems.ts) ; absent : formules génériques
  series: z.string().trim().max(24).optional(), // série du profilé chez le fournisseur (K56, T55 Max…) : les clients demandent « prix m² K56 », elle figure sur le devis
  ref: z.string().max(64).optional(), // même ouvrage demandé à plusieurs menuisiers : posé par le serveur à la demande, il relie les devis d'une même demande
  rate: z.number().min(0).max(1e9).optional(), // prix au m² (ou au ml) propre à cet ouvrage : prime sur les tarifs des réglages et le prix de revient, même si les cotes changent
  unit: z.number().min(0).max(1e10), // prix unitaire en Ar : calculé (tarif ou `rate`) puis modifiable à la main
}).refine((l) => l.category === "mur-rideau" || (l.width <= 6000 && l.height <= 6000), { message: "6000 mm max", path: ["width"] });
export type Line = z.infer<typeof lineSchema>;

const requestSchema = z.object({
  group: z.string().max(64).optional(), // demande envoyée à plusieurs menuisiers : identifiant commun à tous les devis qui en découlent
  message: text(1500),
  siteAddress: text(200),
  wantedDate: text(40),
  // quand les ouvrages ont été déduits du texte du client (assistant) : ce que le menuisier doit vérifier
  fromFeed: z.boolean().optional(), // réponse à une demande publiée sur le fil (lib/feed.ts) : libellés de l'éditeur adaptés
  fromImport: z.boolean().optional(), // devis préparé depuis une demande importée (photo, PDF, Word, Excel : lib/import-draft.ts) : ses points à vérifier restent
  postId: z.uuid().optional(), // devis fait dans l'application AluMg Devis en réponse à cette demande : rattaché à la synchronisation (lib/app-sync.ts)
  intake: z.object({ auto: z.boolean(), checks: z.array(z.object({ lineId: z.string().max(64), keys: z.array(z.string().max(20)).max(8) })).max(30), unsupported: z.array(z.string().max(60)).max(10), urgent: z.boolean() }).optional(),
});
export type QuoteRequest = z.infer<typeof requestSchema>;

// Modèle du devis (feuille et PDF). Personnalisation CADRÉE : le menuisier choisit la mise en page et le style, jamais le fond.
// Les mentions obligatoires (identité, NIF/STAT, numéro, date, validité, client, détail, totaux HT/TVA/TTC, conditions de paiement, signatures)
// sont toujours imprimées, quel que soit le modèle (voir docs/architecture.md).
export const DOC_HEADERS = ["split", "center", "banner"] as const;
export const DOC_TABLES = ["zebra", "lines", "boxed"] as const;
export const DOC_FONTS = ["sans", "serif"] as const;
export const DOC_DENSITIES = ["comfortable", "compact"] as const;
export const docStyleSchema = z.object({
  header: z.enum(DOC_HEADERS), // split : logo + société à gauche, devis à droite ; center : tout centré ; banner : bandeau de couleur
  table: z.enum(DOC_TABLES), // zebra : lignes alternées ; lines : filets ; boxed : grille complète
  font: z.enum(DOC_FONTS),
  density: z.enum(DOC_DENSITIES),
  drawings: z.boolean(), // schéma de chaque ouvrage
  footer: text(300), // message libre en pied de devis (remerciement, conditions particulières)
});
export type DocStyle = z.infer<typeof docStyleSchema>;
// Modèles prêts à l'emploi ; le menuisier part de l'un d'eux puis ajuste (alors « personnalisé »).
export const DOC_PRESETS = {
  classique: { header: "split", table: "zebra", font: "sans", density: "comfortable", drawings: true, footer: "" },
  moderne: { header: "banner", table: "lines", font: "sans", density: "comfortable", drawings: true, footer: "" },
  elegant: { header: "center", table: "boxed", font: "serif", density: "comfortable", drawings: true, footer: "" },
  compact: { header: "split", table: "lines", font: "sans", density: "compact", drawings: false, footer: "" },
} as const satisfies Record<string, DocStyle>;
export type DocPreset = keyof typeof DOC_PRESETS;

// Prestations hors ouvrage (pose, dépose, déplacement…) : lignes libres chiffrées en Ar, comptées dans le total avant remise.
export const SERVICE_KINDS = ["pose", "depose", "deplacement", "autre"] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];
export const serviceSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(SERVICE_KINDS),
  label: text(120),
  qty: z.number().min(0).max(9999),
  price: z.number().min(0).max(1e10), // prix unitaire en Ar
  cost: z.number().min(0).max(1e10).optional(), // coût interne unitaire en Ar : sert à la marge, jamais transmis au client (voir clientView)
});
export type Service = z.infer<typeof serviceSchema>;

export const quoteSchema = z.object({
  id: z.uuid(),
  number: text(32),
  date: z.string().max(40),
  status: z.enum(STATUSES),
  client: z.object({ name: text(120), phone: text(40), address: text(200), email: text(160).default(""), accountId: z.uuid().optional() }), // e-mail : sert à retrouver le compte client à l'envoi ; accountId : compte choisi dans l'annuaire des clients (revérifié par le serveur)
  project: text(200),
  delay: text(120),
  notes: text(600),
  lines: z.array(lineSchema).min(1).max(50),
  services: z.array(serviceSchema).max(20).optional(),
  warranty: z.number().int().min(0).max(240).optional(), // garantie en mois (absent ou 0 : non indiquée)
  docStyle: docStyleSchema.optional(), // modèle propre à ce devis ; absent : le modèle des réglages
  discount: z.number().min(0).max(100).default(0), // remise en % sur le total HT
  // ouvrages qui ne sont plus valables : le client les a validés chez un autre menuisier (posé par le serveur ; ils ne comptent plus dans le prix)
  taken: z.record(z.string(), z.object({ by: z.string().max(120), at: z.string().max(40) })).optional(),
  lineReviews: z.record(z.string(), lineReviewSchema).optional(), // avis du client par ouvrage (posé par le serveur ; une modification d'un ouvrage efface son avis)
  changeTopic: z.enum(CHANGE_TOPICS).optional(), // objet de la dernière demande de modification du client (posé par le serveur, effacé à l'envoi)
  lostReason: z.enum(CLOSE_REASONS).optional(), // motif de clôture, posé par le serveur : refus du client (avec son motif) ou demande écartée par le menuisier
  // champs gérés par le serveur : ignorés quand le client de l'API les envoie
  clientId: z.uuid().nullable().optional(),
  progress: z.number().int().min(0).max(100).default(0),
  rev: z.number().int().min(0).default(0), // révision : +1 à chaque modification d'un devis déjà envoyé ; le client répond à une révision précise
  request: requestSchema.nullable().optional(),
  // figés à la création : modifier les réglages ne change pas un devis déjà émis
  terms: z.object({ tva: z.number().min(0).max(100), deposit: z.number().min(0).max(100), validityDays: z.number().int().min(1).max(365) }),
});
export type Quote = z.infer<typeof quoteSchema>;

// ---------- Tarifs et majorations ----------
export const TARIFF_KEYS = [
  "fenetre.coulissant",
  "fenetre.ouvrant",
  "fenetre.oscillo",
  "fenetre.soufflet",
  "fenetre.jalousie",
  "fenetre.fixe",
  "porte.coulissant",
  "porte.ouvrant",
  "volet.roulant",
  "volet.rideau",
  "garde-corps.barreaudage",
  "garde-corps.verre",
  "cloison.fixe",
  "mur-rideau.vec",
  "mur-rideau.capot",
  "mur-rideau.soufflet",
] as const;
export type TariffKey = (typeof TARIFF_KEYS)[number];
export type Tariffs = Record<TariffKey, number>; // Ar par m² (ou par mètre, voir TARIFF_UNITS), gamme asiatique, profil blanc, verre clair 5 mm
// Unité d'un tarif : m² (surface) ou ml (mètre linéaire, sur la largeur de l'ouvrage : garde-corps, cloison…).
export const TARIFF_UNITS = ["m2", "ml"] as const;
export type TariffUnit = (typeof TARIFF_UNITS)[number];

// Majorations en % du prix de base. `group` ne sert qu'à l'affichage dans les réglages.
export const SURCHARGES: readonly { key: string; group: Label; label: Label; def: number }[] = [
  { key: "range.europeen", group: "surcharge.group.range", label: "range.europeen", def: 35 },
  { key: "finish.anodise", group: "surcharge.group.finish", label: "finish.group.anodise", def: 5 },
  { key: "finish.fauxbois", group: "surcharge.group.finish", label: "finish.group.fauxbois", def: 15 },
  ...GLASSES.filter((g) => g.id !== "clair").map((g, i) => ({
    key: `glass.${g.id}`,
    group: "surcharge.group.glass" as Label,
    label: g.label as Label,
    def: [8, 8, 8, 15, 25, 20, 10][i],
  })),
  ...THICKNESSES.filter((t) => t !== "4" && t !== "5").map((t, i) => ({
    key: `thickness.${t}`,
    group: "surcharge.group.thickness" as Label,
    label: `thickness.${t}` as Label,
    def: [5, 12, 20, 45, 70][i],
  })),
  { key: "pattern.any", group: "surcharge.group.glass", label: "surcharge.pattern", def: 8 },
  { key: "extra.moustiquaire", group: "surcharge.group.extras", label: "extra.moustiquaire", def: 6 },
  { key: "extra.grille", group: "surcharge.group.extras", label: "extra.grille", def: 12 },
  { key: "control.motorise", group: "surcharge.group.shutter", label: "control.motorise", def: 45 },
  { key: "volet.box.encastre", group: "surcharge.group.shutter", label: "box.encastre", def: 10 },
  { key: "volet.box.tunnel", group: "surcharge.group.shutter", label: "box.tunnel", def: -15 },
  { key: "volet.slat.55", group: "surcharge.group.shutter", label: "slat.55", def: -5 },
  { key: "volet.slat.perforee", group: "surcharge.group.shutter", label: "slat.perforee", def: 6 },
  { key: "volet.slat.grille", group: "surcharge.group.shutter", label: "slat.grille", def: 10 },
  { key: "volet.net", group: "surcharge.group.shutter", label: "editor.vnet", def: 20 },
];
export const SURCHARGE_DEFAULTS: Record<string, number> = Object.fromEntries(SURCHARGES.map((s) => [s.key, s.def]));

// ---------- Marché des profilés : ce que le menuisier peut acheter (longueurs de barre et prix) ----------
export const PROFILE_KEYS: readonly Label[] = [
  "pf.dormant", "pf.sash", "pf.battement", "pf.mid", "pf.louvre", "pf.box", "pf.guide",
  "pf.slat", "pf.shaft", "pf.slatR", "pf.post", "pf.rail", "pf.bar", "pf.mullion",
  "pf.cwMullion", "pf.cwTransom", "pf.cwPlate", "pf.cwCover", "pf.cwFrame", "pf.cwVent",
];
// Accessoires (quincaillerie) : prix à l'unité ou au mètre ; les quantités par ouvrage sont calculées (voir accessoriesFor).
// Valeurs d'exemple au niveau de la quincaillerie courante d'Antananarivo (modèles d'entrée de gamme), estimées en déc. 2026 : à remplacer par les prix du fournisseur.
export const ACCESSORIES = [
  { key: "acc.handle", unit: "piece", def: 8000 },
  { key: "acc.doorHandle", unit: "piece", def: 25000 },
  { key: "acc.knob", unit: "piece", def: 10000 },
  { key: "acc.lock", unit: "piece", def: 30000 },
  { key: "acc.hinge", unit: "piece", def: 4000 },
  { key: "acc.roller", unit: "piece", def: 2500 },
  { key: "acc.sliderLock", unit: "piece", def: 5000 },
  { key: "acc.seal", unit: "ml", def: 800 },
  { key: "acc.net", unit: "piece", def: 20000 },
  { key: "acc.plate", unit: "piece", def: 5000 },
  { key: "acc.motor", unit: "piece", def: 150000 },
  { key: "acc.crank", unit: "piece", def: 18000 },
  { key: "acc.silicone", unit: "piece", def: 5000 },
  // mur-rideau (grille à capot serreur)
  { key: "acc.cwBracket", unit: "piece", def: 25000 },
  { key: "acc.cwTee", unit: "piece", def: 4000 },
  { key: "acc.cwGasket", unit: "ml", def: 2500 },
  { key: "acc.cwScrew", unit: "piece", def: 500 },
  { key: "acc.cwBlock", unit: "piece", def: 1500 },
  { key: "acc.cwSealant", unit: "piece", def: 18000 },
  { key: "acc.cwStructural", unit: "piece", def: 35000 },
  { key: "acc.cwClip", unit: "piece", def: 1500 },
  { key: "acc.cwArm", unit: "piece", def: 30000 },
  { key: "acc.cwSplice", unit: "piece", def: 20000 },
  { key: "acc.cwStop", unit: "piece", def: 15000 },
] as const satisfies readonly { key: Label; unit: "piece" | "ml"; def: number }[];
export type AccessoryKey = (typeof ACCESSORIES)[number]["key"];
// Verre : prix au m² pour une épaisseur simple de 4 à 6 mm ; le double vitrage et les fortes épaisseurs sont majorés dans le calcul.
// estimations bon marché (déc. 2026), à remplacer par les prix du vitrier
export const GLASS_PRICE_DEFAULTS: Record<string, number> = { clair: 45000, "teinte-bronze": 65000, "teinte-gris": 65000, "teinte-vert": 65000, reflechissant: 80000, feuillete: 110000, trempe: 100000, depoli: 60000 };

// Article ajouté par le menuisier (profilé, accessoire, verre ou autre matériau absent de la liste) : il ne passe pas dans le calcul automatique,
// il s'ajoute à un devis comme prestation (voir ServicesEditor).
export const ITEM_TABS = ["profiles", "accessories", "glass"] as const;
export const ITEM_UNITS = ["bar", "ml", "piece", "m2"] as const;
export type CatalogItem = { id: string; tab: (typeof ITEM_TABS)[number]; name: string; unit: (typeof ITEM_UNITS)[number]; price: number; length?: number; supplier?: string; of?: string };
// length : longueur de la barre (mm), unité « barre » seulement ; supplier : chez qui ce prix (même article, prix différents selon le fournisseur) ;
// of : ligne de la liste du calcul à laquelle l'article correspond (profilé « pf.* », accessoire « acc.* », verre), pour en devenir le prix de référence
export type Offer = { length: number; price: number; off?: boolean }; // une barre à l'achat : longueur (mm), prix (Ar) ; off : plus disponible chez le fournisseur
export type Market = {
  offers: Record<string, Offer[]>; // par profilé, pour la gamme asiatique et un profilé blanc
  rangeMarkup: number; // % ajouté au prix de la barre en gamme européenne
  finishMarkup: { anodise: number; fauxbois: number }; // % ajouté pour un profilé anodisé ou faux bois (par défaut du groupe)
  finishPct?: Partial<Record<FinishId, number>>; // majoration propre à une couleur : remplace celle de son groupe
  accessories?: Record<string, number>; // prix par accessoire (Ar, à la pièce ou au mètre)
  glass?: Record<string, number>; // prix du verre au m², par type
  panel?: number; // prix d'un panneau plein (porte pleine ou semi-vitrée) au m²
  glassWaste?: number; // % de chute de découpe ajouté à la surface de verre et de panneau achetée
  supplier?: string; // fournisseur de référence de ces prix
  priceDate?: string; // date (AAAA-MM-JJ) de la dernière mise à jour des prix : un prix ancien est signalé
  items?: CatalogItem[]; // articles ajoutés par le menuisier
  off?: { ranges?: Line["range"][]; finishes?: FinishId[]; profiles?: string[] }; // ce que les fournisseurs n'ont pas (tout est disponible par défaut)
  systems?: ProfileSystem[]; // gammes du menuisier : profilés, barres et formules de débit (lib/systems.ts)
};

// Disponibilité et majoration lues dans le catalogue des fournisseurs.
export const rangeOn = (m: Market, r: Line["range"]) => !m.off?.ranges?.includes(r);
export const finishOn = (m: Market, f: FinishId) => !m.off?.finishes?.includes(f);
export const profileOn = (m: Market, p: string) => !m.off?.profiles?.includes(p);
export const groupMarkup = (m: Market, f: FinishId) => {
  const g = FINISHES.find((x) => x.id === f)?.group;
  return g === "anodise" ? m.finishMarkup.anodise : g === "fauxbois" ? m.finishMarkup.fauxbois : 0;
};
export const finishMarkup = (m: Market, f: FinishId) => m.finishPct?.[f] ?? groupMarkup(m, f);

// valeurs d'exemple : prix d'une barre de 6 m ; la barre de 4 m est proposée à ~72 % du prix
// Prix d'une barre de 6 m, gamme asiatique, blanc. Une annonce d'Antananarivo (déc. 2026) vend bâti T45 et ouvrant K56 à 70 000 Ar la barre de 5,80 m,
// soit ~72 000 Ar les 6 m : c'est le prix en gamme européenne (60 000 + rangeMarkup de 20 %, l'écart des prix au m² B65 / K56 : 235 000 / 280 000).
// Les autres profilés en proportion. Valeurs d'exemple, à remplacer par les prix du fournisseur.
const BAR_PRICE: Record<string, number> = {
  "pf.dormant": 60000, "pf.sash": 60000, "pf.battement": 42000, "pf.mid": 38000, "pf.louvre": 29000, "pf.box": 75000, "pf.guide": 42000,
  "pf.slat": 29000, "pf.shaft": 33000, "pf.slatR": 25000, "pf.post": 62000, "pf.rail": 50000, "pf.bar": 21000, "pf.mullion": 50000,
  "pf.cwMullion": 160000, "pf.cwTransom": 120000, "pf.cwPlate": 45000, "pf.cwCover": 40000, "pf.cwFrame": 55000, "pf.cwVent": 75000, // mur-rideau : montant et traverse tubulaires, serreur, capot
};
const LEGACY_BAR_PRICE: Record<string, number> = { ...BAR_PRICE, "pf.dormant": 85000, "pf.sash": 70000, "pf.battement": 60000, "pf.mid": 55000, "pf.louvre": 40000, "pf.box": 120000, "pf.guide": 65000, "pf.slat": 45000, "pf.shaft": 50000, "pf.slatR": 38000, "pf.post": 90000, "pf.rail": 75000, "pf.bar": 30000, "pf.mullion": 70000 };
const barOffers = (prices: Record<string, number>) => Object.fromEntries(PROFILE_KEYS.map((k) => [k, [{ length: 6000, price: prices[k] }, { length: 4000, price: Math.round((prices[k] * 0.72) / 1000) * 1000 }]]));
// Anciennes offres d'exemple (avant déc. 2026) : un compte qui les a gardées n'a pas réglé ses prix fournisseurs (voir calibration dans costing.ts).
export const LEGACY_OFFERS = barOffers(LEGACY_BAR_PRICE);
export const DEFAULT_MARKET: Market = {
  offers: barOffers(BAR_PRICE),
  rangeMarkup: 20, // gamme européenne : +20 % sur la barre (avant déc. 2026 : 40 %, estimation sans source)
  finishMarkup: { anodise: 12, fauxbois: 30 },
  accessories: Object.fromEntries(ACCESSORIES.map((a) => [a.key, a.def])),
  glass: GLASS_PRICE_DEFAULTS,
  panel: 90000,
  glassWaste: 10,
};

const offerSchema = z.object({ length: z.number().int().min(500).max(12000), price: z.number().min(0).max(1e8), off: z.boolean().optional() });
export const marketSchema = z.object({
  offers: z.record(z.string(), z.array(offerSchema).max(8)),
  rangeMarkup: z.number().min(-90).max(500),
  finishMarkup: z.object({ anodise: z.number().min(-90).max(500), fauxbois: z.number().min(-90).max(500) }),
  accessories: z.record(z.string(), z.number().min(0).max(1e8)).optional(),
  glass: z.record(z.string(), z.number().min(0).max(1e8)).optional(),
  panel: z.number().min(0).max(1e8).optional(),
  glassWaste: z.number().min(0).max(100).optional(),
  supplier: text(120).optional(),
  priceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  finishPct: z.partialRecord(z.enum(FINISH_IDS), z.number().min(-90).max(500)).optional(),
  items: z.array(z.object({ id: z.string().min(1).max(64), tab: z.enum(ITEM_TABS), name: text(120), unit: z.enum(ITEM_UNITS), price: z.number().min(0).max(1e8), length: z.number().int().min(100).max(12000).optional(), supplier: text(120).optional(), of: z.string().max(40).optional() })).max(100).optional(),
  off: z.object({ ranges: z.array(z.enum(RANGES)).max(RANGES.length).optional(), finishes: z.array(z.enum(FINISH_IDS)).max(FINISHES.length).optional(), profiles: z.array(z.string().max(120)).max(200).optional() }).optional(),
  systems: z.array(profileSystemSchema).max(30).optional(),
});


// Article rattaché à une ligne du calcul : son unité est imposée par cette ligne (barre pour un profilé, unité de l'accessoire, m² pour un verre).
export const itemUnitFor = (tab: CatalogItem["tab"], of: string): CatalogItem["unit"] =>
  tab === "profiles" ? "bar" : tab === "glass" ? "m2" : (ACCESSORIES.find((a) => a.key === of)?.unit ?? "piece");
// L'article est-il le prix que le calcul utilise ? Comparé au catalogue lui-même (jamais un drapeau qui pourrait mentir après une modification de la liste).
export function isRefItem(m: Market, x: CatalogItem) {
  if (!x.of) return false;
  if (x.tab === "profiles") return profileOn(m, x.of) && !!m.offers[x.of]?.some((o) => !o.off && o.length === x.length && o.price === x.price);
  return (x.tab === "glass" ? m.glass : m.accessories)?.[x.of] === x.price;
}
// Enregistre un article (ajout ou modification) ; asRef : son prix remplace celui de la ligne du calcul (pour un profilé, la barre de même longueur, ajoutée au besoin).
export function saveItem(m: Market, x: CatalogItem, asRef: boolean): Market {
  const items = m.items?.some((y) => y.id === x.id) ? m.items.map((y) => (y.id === x.id ? x : y)) : [...(m.items ?? []), x];
  const next = { ...m, items };
  if (!asRef || !x.of) return next;
  if (x.tab === "glass") return { ...next, glass: { ...m.glass, [x.of]: x.price } };
  if (x.tab === "accessories") return { ...next, accessories: { ...m.accessories, [x.of]: x.price } };
  const length = x.length ?? 6000;
  const list = m.offers[x.of] ?? [];
  const offers = list.some((o) => o.length === length) ? list.map((o) => (o.length === length ? { length, price: x.price } : o)) : [...list, { length, price: x.price }].slice(-8);
  return { ...next, offers: { ...m.offers, [x.of]: offers }, off: { ...m.off, profiles: m.off?.profiles?.filter((k) => k !== x.of) } }; // la référence remet le profilé en vente
}

// Révision des prix en un geste (hausse de l'aluminium, du verre, de l'ariary) : chaque prix varie de pct %, arrondi à 100 Ar ; un prix à 0 (non renseigné) reste à 0.
export const revise = (price: number, pct: number) => (price > 0 ? Math.max(100, Math.round((price * (1 + pct / 100)) / 100) * 100) : price);
export const reviseAll = <P extends Record<string, number>>(prices: P, pct: number) => Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, revise(v, pct)])) as P;
// Catalogue fournisseur : barres de profilés, accessoires, verre et panneau ; la date des prix devient celle du jour.
export function reviseMarket(m: Market, pct: number, today: string): Market {
  return {
    ...m,
    offers: Object.fromEntries(Object.entries(m.offers).map(([k, list]) => [k, list.map((o) => ({ ...o, price: revise(o.price, pct) }))])),
    accessories: m.accessories && reviseAll(m.accessories, pct),
    glass: m.glass && reviseAll(m.glass, pct),
    panel: m.panel === undefined ? undefined : revise(m.panel, pct),
    items: m.items?.map((x) => ({ ...x, price: revise(x.price, pct) })),
    systems: m.systems?.map((x) => ({ ...x, profiles: x.profiles.map((p) => ({ ...p, offers: p.offers.map((o) => ({ ...o, price: revise(o.price, pct) })) })), acc: x.acc.map((a) => ({ ...a, price: revise(a.price, pct) })) })),
    priceDate: today,
  };
}

// Chiffrage au prix de revient : temps de travail (minutes) par ouvrage et taux horaire, frais généraux et marge en %.
export const laborSchema = z.object({
  rate: z.number().min(0).max(1e6), // Ar / heure
  fixedMin: z.number().min(0).max(600), // préparation, assemblage, finition : par ouvrage
  cutMin: z.number().min(0).max(30), // par coupe de profilé
  leafMin: z.number().min(0).max(300), // par vantail (montage, quincaillerie)
  glazingMin: z.number().min(0).max(120), // par m² de verre posé
});
export type Labor = z.infer<typeof laborSchema>;
export const PRICING_MODES = ["m2", "cost"] as const;

export const settingsSchema = z.object({
  company: text(120),
  address: text(200),
  phone: text(60),
  email: text(120),
  website: text(120),
  nif: text(40),
  stat: text(40),
  paymentInfo: text(300),
  barLength: z.number().int().min(3000).max(8000),
  kerf: z.number().min(0).max(20),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logo: dataImage(700_000),
  signature: dataImage(700_000),
  signer: text(120),
  // bas du devis personnalisable (facultatifs : les anciennes versions de l'application ne les envoient pas)
  stamp: dataImage(700_000).optional(), // cachet de l'entreprise, imprimé sous la signature
  conditions: text(800).optional(), // conditions générales, une par ligne, après les conditions de paiement
  signSupplierLabel: text(60).optional(), // titre de la case de signature du menuisier (défaut : « Le menuisier »)
  signClientLabel: text(100).optional(), // titre de la case du client (défaut : « Bon pour accord… »)
  tva: z.number().min(0).max(100),
  deposit: z.number().min(0).max(100),
  validityDays: z.number().int().min(1).max(365),
  minArea: z.number().min(0).max(10),
  docStyle: docStyleSchema,
  pricing: z.enum(PRICING_MODES), // m2 : tarif au m² ; cost : matière + main-d'œuvre + frais + marge
  labor: laborSchema,
  overheadPct: z.number().min(0).max(200), // frais généraux, en % du déboursé sec
  servicePrices: z.record(z.string(), z.object({ price: z.number().min(0).max(1e10), cost: z.number().min(0).max(1e10) })), // tarif des prestations (pose, dépose…) : prix et coût préremplis dans un devis
  marginPct: z.number().min(0).max(300), // marge visée, en % du prix de revient
  minMarginPct: z.number().min(0).max(100), // sous ce seuil, l'éditeur alerte
  tariffs: z.record(z.string(), z.number().min(0).max(1e9)),
  tariffUnits: z.record(z.string(), z.enum(TARIFF_UNITS)).optional(), // absent : tout au m²
  // prix au m² (ou au ml) par série de profilé : remplace le tarif du type d'ouvrage quand l'ouvrage porte cette série (« K56 », « B65 »…)
  seriesTariffs: z.array(z.object({ series: z.string().trim().max(24), key: z.enum(TARIFF_KEYS), price: z.number().min(0).max(1e9) })).max(60).optional(),
  surcharges: z.record(z.string(), z.number().min(-90).max(500)),
  market: marketSchema,
});
export type Settings = z.infer<typeof settingsSchema> & { tariffs: Tariffs };
// Ce que le client voit de l'entreprise sur son devis (les mêmes mentions que sur le PDF) : jamais les tarifs ni les prix d'achat.
export const ISSUER_KEYS = ["company", "address", "phone", "email", "website", "nif", "stat", "logo", "accent", "paymentInfo", "signature", "signer", "stamp", "conditions", "signSupplierLabel", "signClientLabel", "minArea", "tariffUnits", "docStyle"] as const;
export type Issuer = Pick<Settings, (typeof ISSUER_KEYS)[number]>;

// Anciens tarifs d'exemple : un compte qui les a gardés n'a pas réglé ses prix (voir calibration dans costing.ts).
export const LEGACY_TARIFFS: Tariffs = {
  "fenetre.coulissant": 450000, "fenetre.ouvrant": 480000, "fenetre.oscillo": 520000, "fenetre.soufflet": 400000, "fenetre.jalousie": 350000, "fenetre.fixe": 300000,
  "porte.coulissant": 520000, "porte.ouvrant": 560000, "volet.roulant": 380000, "volet.rideau": 300000,
  "garde-corps.barreaudage": 350000, "garde-corps.verre": 700000, "cloison.fixe": 420000, "mur-rideau.vec": 750000, "mur-rideau.capot": 650000, "mur-rideau.soufflet": 900000,
};

export const DEFAULT_SETTINGS: Settings = {
  company: "",
  address: "",
  phone: "",
  email: "",
  website: "",
  nif: "",
  stat: "",
  paymentInfo: "",
  barLength: 6000,
  kerf: 5,
  accent: "#1a74c7", // couleur de l'application (--primary)
  logo: "",
  signature: "",
  signer: "",
  stamp: "",
  // acompte, solde, délai et garantie sont déjà imprimés à part : rien à répéter ici
  conditions: "",
  signSupplierLabel: "",
  signClientLabel: "",
  tva: 20,
  deposit: 50,
  validityDays: 30,
  minArea: 1,
  docStyle: { ...DOC_PRESETS.classique },
  pricing: "m2",
  labor: { rate: 5000, fixedMin: 30, cutMin: 1.5, leafMin: 45, glazingMin: 20 }, // valeurs d'exemple à calibrer sur l'atelier
  overheadPct: 15,
  marginPct: 30,
  servicePrices: { pose: { price: 120000, cost: 80000 }, depose: { price: 45000, cost: 28000 }, deplacement: { price: 60000, cost: 40000 }, autre: { price: 0, cost: 0 } }, // valeurs d'exemple à calibrer
  minMarginPct: 15,
  // valeurs d'exemple, d'après une liste de prix d'atelier d'Antananarivo (déc. 2026) : fenêtre coulissante B65 235 000, fenêtre et porte coulissante K56 280 000,
  // fenêtre ouvrante à partir de 320 000, porte ouvrante à partir de 350 000, volet roulant alu 500 000, volet galvanisé (rideau) 260 000 Ar/m² ;
  // naco / à soufflet « selon les dimensions » : 400 000 gardé (étude de nov. 2026). Fixe, garde-corps, cloison, mur-rideau : estimations sans prix publié, à régler.
  // Chaque menuisier règle ses propres prix au m², et peut en fixer un par ouvrage (`rate`).
  tariffs: {
    "fenetre.coulissant": 235000,
    "fenetre.ouvrant": 320000,
    "fenetre.oscillo": 520000, // plus proposé (voir HIDDEN_OPENINGS), gardé pour relire les anciens devis
    "fenetre.soufflet": 400000,
    "fenetre.jalousie": 400000,
    "fenetre.fixe": 200000,
    "porte.coulissant": 280000,
    "porte.ouvrant": 350000,
    "volet.roulant": 500000,
    "volet.rideau": 260000,
    "garde-corps.barreaudage": 350000,
    "garde-corps.verre": 700000,
    "cloison.fixe": 420000,
    "mur-rideau.vec": 750000, // estimations sans prix publié, à régler
    "mur-rideau.capot": 650000,
    "mur-rideau.soufflet": 900000, // ouvrant à soufflet dans la façade (cadre, compas, poignée, joint) : au m² de soufflet
  },
  seriesTariffs: [
    { series: "B65", key: "fenetre.coulissant", price: 235000 },
    { series: "K56", key: "fenetre.coulissant", price: 280000 },
    { series: "K56", key: "porte.coulissant", price: 280000 },
  ],
  surcharges: SURCHARGE_DEFAULTS,
  market: DEFAULT_MARKET,
};

// Anciennes valeurs par défaut, enregistrées telles quelles par les comptes qui ne les ont jamais changées : l'ancien vert de l'application,
// et une condition « 70 % à l'avance » qui contredisait l'acompte par défaut de 50 %.
const LEGACY_ACCENT = "#243b32";
const LEGACY_CONDITIONS = "Mode de paiement : 70 % à l'avance, 30 % à la livraison et pose.";

// Complète une valeur lue en base avec les valeurs par défaut (nouvelles clés ajoutées après coup).
export const withDefaults = (s: Partial<Settings> | null | undefined): Settings => ({
  ...DEFAULT_SETTINGS,
  ...s,
  accent: !s?.accent || s.accent.toLowerCase() === LEGACY_ACCENT ? DEFAULT_SETTINGS.accent : s.accent,
  conditions: s?.conditions === LEGACY_CONDITIONS ? "" : (s?.conditions ?? DEFAULT_SETTINGS.conditions),
  docStyle: { ...DEFAULT_SETTINGS.docStyle, ...s?.docStyle },
  labor: { ...DEFAULT_SETTINGS.labor, ...s?.labor },
  tariffs: { ...DEFAULT_SETTINGS.tariffs, ...s?.tariffs },
  servicePrices: { ...DEFAULT_SETTINGS.servicePrices, ...s?.servicePrices },
  surcharges: { ...SURCHARGE_DEFAULTS, ...s?.surcharges },
  market: {
    offers: { ...DEFAULT_MARKET.offers, ...s?.market?.offers },
    rangeMarkup: s?.market?.rangeMarkup ?? DEFAULT_MARKET.rangeMarkup,
    finishMarkup: { ...DEFAULT_MARKET.finishMarkup, ...s?.market?.finishMarkup },
    finishPct: s?.market?.finishPct,
    accessories: { ...DEFAULT_MARKET.accessories, ...s?.market?.accessories },
    glass: { ...DEFAULT_MARKET.glass, ...s?.market?.glass },
    panel: s?.market?.panel ?? DEFAULT_MARKET.panel,
    glassWaste: s?.market?.glassWaste ?? DEFAULT_MARKET.glassWaste,
    supplier: s?.market?.supplier,
    priceDate: s?.market?.priceDate,
    items: s?.market?.items,
    off: s?.market?.off,
    systems: s?.market?.systems,
  },
});
