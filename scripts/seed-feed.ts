/**
 * Publie dans le fil les messages de l'équipe AluMg (présentation, tutos, astuces), en attendant les premières demandes des clients.
 *
 *   npm run feed:seed
 *
 * Base visée : DATABASE_URL si défini (production), sinon la base locale .data/pglite (arrêtez `npm run dev` avant : un seul processus).
 * Relançable : un message déjà publié (même texte, même auteur) n'est pas repris. Nécessite Internet (photos Pexels).
 * Chaque message vise son public (clients, menuisiers ou tous, colonne posts.audience).
 * Auteur : compte « AluMg » (rôle admin, mot de passe aléatoire jamais affiché) ; le fil le présente comme « Équipe AluMg »,
 * sans bouton de devis (components/feed/PostCard.tsx, lib/feed.ts).
 * Photos : Pexels, licence libre y compris commerciale (https://www.pexels.com/license/) ; illustrations : dessinées ici en SVG.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { getDb, schema } from "../lib/db";
import { hashPassword } from "../lib/password";

const EMAIL = "equipe@alumg.local";
const NAME = "AluMg";
const BLUE = "#1A74C7";
const ORANGE = "#FF9F43";
const INK = "#0F2540";
const FONT = "Helvetica, Arial, sans-serif";

type Img = { name: string; load: () => Promise<Buffer> };
const pexels = (id: number, name: string): Img => ({
  name,
  load: async () => {
    const res = await fetch(`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600`, { headers: { "User-Agent": "Mozilla/5.0 AluMg" } });
    if (!res.ok) throw new Error(`photo Pexels ${id} : ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
});
const local = (path: string, name: string): Img => ({ name, load: async () => readFileSync(path) });
const drawing = (svg: string, name: string): Img => ({ name, load: async () => Buffer.from(svg) });

const card = (x: number, n: string, title: string, line1: string, line2: string, icon: string) => `
  <g transform="translate(${x} 250)">
    <rect width="340" height="440" rx="28" fill="#fff" stroke="#D7E3F1" stroke-width="2"/>
    <circle cx="170" cy="40" r="34" fill="${ORANGE}"/><text x="170" y="53" font-size="36" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT}">${n}</text>
    <g transform="translate(110 110)">${icon}</g>
    <text x="170" y="320" font-size="34" font-weight="700" fill="${INK}" text-anchor="middle" font-family="${FONT}">${title}</text>
    <text x="170" y="368" font-size="24" fill="#4A607A" text-anchor="middle" font-family="${FONT}">${line1}</text>
    <text x="170" y="402" font-size="24" fill="#4A607A" text-anchor="middle" font-family="${FONT}">${line2}</text>
  </g>`;
const arrow = (x: number) => `<path d="M${x} 470h40m-14-14 14 14-14 14" stroke="${BLUE}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

// Tuto : la demande en trois étapes.
const STEPS = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <rect width="1200" height="800" fill="#EEF4FB"/>
  <path d="M0 0h1200v190H0z" fill="${BLUE}"/>
  <path d="M60 60h22v52h52v22H60z" fill="#fff"/><path d="M98 60h36v36H98z" fill="${ORANGE}"/>
  <text x="160" y="112" font-size="50" font-weight="700" fill="#fff" font-family="${FONT}">Votre demande de devis en 3 étapes</text>
  <text x="160" y="155" font-size="26" fill="#D6E8FA" font-family="${FONT}">Gratuit, sans engagement, vos coordonnées restent privées</text>
  ${card(40, "1", "Décrivez", "fenêtre, porte, volet…", "mesures et photos", `<rect width="120" height="150" rx="6" fill="none" stroke="${BLUE}" stroke-width="10"/><path d="M60 0v150M0 75h120" stroke="${BLUE}" stroke-width="8"/>`)}
  ${arrow(386)}
  ${card(430, "2", "Recevez", "les devis des", "menuisiers de la zone", `<rect x="10" width="100" height="135" rx="8" fill="none" stroke="${BLUE}" stroke-width="10"/><path d="M35 40h50M35 70h50M35 100h30" stroke="${BLUE}" stroke-width="8" stroke-linecap="round"/><circle cx="105" cy="130" r="26" fill="${ORANGE}"/><path d="M93 130l9 9 16-18" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>`)}
  ${arrow(776)}
  ${card(820, "3", "Choisissez", "prix, avis, délai :", "vous décidez", `<path d="M60 10l15 34 37 4-28 25 8 37-32-19-32 19 8-37-28-25 37-4z" fill="${ORANGE}"/><rect x="10" y="125" width="100" height="18" rx="9" fill="${BLUE}"/>`)}
  <text x="600" y="755" font-size="26" fill="${INK}" text-anchor="middle" font-family="${FONT}">Fil des demandes  ›  « Publier la demande »</text>
</svg>`;

// Astuce : mesurer le tableau d'une fenêtre (3 largeurs, 3 hauteurs, garder la plus petite).
const dim = (x1: number, y1: number, x2: number, y2: number, label: string, lx: number, ly: number) => `
  <path d="M${x1} ${y1}L${x2} ${y2}" stroke="${ORANGE}" stroke-width="5" marker-start="url(#a)" marker-end="url(#a)"/>
  <rect x="${lx - 34}" y="${ly - 26}" width="68" height="38" rx="19" fill="${ORANGE}"/><text x="${lx}" y="${ly + 2}" font-size="24" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT}">${label}</text>`;
const MEASURE = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs><marker id="a" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0l10 5-10 5z" fill="${ORANGE}"/></marker>
  <pattern id="b" width="60" height="30" patternUnits="userSpaceOnUse"><path d="M0 29.5h60M30 0v30" stroke="#D9CBB8" stroke-width="2"/></pattern></defs>
  <rect width="1200" height="800" fill="#F6F1EA"/>
  <rect x="60" y="110" width="640" height="640" fill="url(#b)"/>
  <rect x="150" y="190" width="460" height="480" fill="#CFE3F6" stroke="#8A9BB0" stroke-width="10"/>
  <path d="M380 190v480" stroke="#8A9BB0" stroke-width="8"/>
  ${dim(160, 230, 600, 230, "L1", 480, 222)}${dim(160, 430, 600, 430, "L2", 480, 422)}${dim(160, 630, 600, 630, "L3", 480, 622)}
  ${dim(190, 200, 190, 660, "H1", 190, 330)}${dim(300, 200, 300, 660, "H2", 300, 530)}${dim(570, 200, 570, 660, "H3", 570, 330)}
  <text x="60" y="80" font-size="44" font-weight="700" fill="${INK}" font-family="${FONT}">Bien mesurer votre ouverture</text>
  <g font-family="${FONT}" fill="${INK}">
    <circle cx="770" cy="236" r="24" fill="${BLUE}"/><text x="770" y="245" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">1</text>
    <text x="810" y="232" font-size="28" font-weight="700">3 largeurs</text><text x="810" y="266" font-size="22" fill="#4A607A">en haut, au milieu, en bas</text>
    <circle cx="770" cy="356" r="24" fill="${BLUE}"/><text x="770" y="365" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">2</text>
    <text x="810" y="352" font-size="28" font-weight="700">3 hauteurs</text><text x="810" y="386" font-size="22" fill="#4A607A">à gauche, au centre, à droite</text>
    <circle cx="770" cy="476" r="24" fill="${BLUE}"/><text x="770" y="485" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">3</text>
    <text x="810" y="472" font-size="28" font-weight="700">Gardez la plus petite</text><text x="810" y="506" font-size="22" fill="#4A607A">le mur n'est jamais droit</text>
    <circle cx="770" cy="596" r="24" fill="${BLUE}"/><text x="770" y="605" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">4</text>
    <text x="810" y="592" font-size="28" font-weight="700">En centimètres</text><text x="810" y="626" font-size="22" fill="#4A607A">de tableau à tableau, sans l'enduit</text>
  </g>
  <rect x="730" y="680" width="430" height="62" rx="31" fill="${BLUE}"/><text x="945" y="720" font-size="24" font-weight="700" fill="#fff" text-anchor="middle" font-family="${FONT}">Pas sûr ? Le menuisier vient mesurer</text>
</svg>`;

// Du plus ancien au plus récent : le message d'accueil arrive en tête du fil.
const POSTS: { body: string; images: Img[]; audience?: "client" | "menuisier" }[] = [
  {
    body: `🛡️ Vos coordonnées restent privées

Quand vous publiez une demande dans le fil :
• votre numéro et votre e-mail ne sont jamais affichés ;
• les menuisiers voient seulement votre prénom, votre ville et votre besoin ;
• vous échangez avec eux dans la messagerie AluMg, et c'est vous qui choisissez à qui donner votre numéro.

Une demande n'est plus d'actualité ? Retirez-la d'un geste (« Retirer la demande », icône corbeille) : elle disparaît du fil.`,
    images: [],
    audience: "client",
  },
  {
    body: `🔍 Le profilé, ça compte

Deux fenêtres de même taille peuvent avoir des prix très différents. La raison est souvent dans le profilé :
• la série (K56 pour le coulissant, T55 pour l'ouvrant…) et son épaisseur ;
• la qualité « norme européenne » ou standard ;
• la finition : blanc, anthracite, faux bois, brun sépia…
• le vitrage : clair, antélio bleu, feuilleté ou trempé.

Dans votre demande, précisez ce que vous voulez, ou laissez le menuisier vous conseiller : chaque devis détaille la série et le vitrage proposés, pour comparer à qualité égale.`,
    images: [pexels(9729601, "profile-aluminium.jpg"), pexels(9729583, "choix-du-profile.jpg")],
  },
  {
    body: `↔️ Coulissant ou ouvrant : lequel choisir ?

Coulissant 👈 gain de place : les vantaux glissent l'un sur l'autre, parfait pour une baie, une cuisine ou un balcon étroit. Souvent le plus économique.

Ouvrant (à la française) 👉 ouverture totale et meilleure étanchéité à l'air et à la pluie. Idéal pour une chambre ou une salle de bain.

Vous hésitez ? Écrivez simplement « je ne sais pas » dans votre demande : les menuisiers vous proposeront la solution adaptée à votre pièce.`,
    images: [local("public/demo/work/coul2-1.jpg", "fenetre-coulissante.jpg"), local("public/demo/work/ouv2-1.jpg", "fenetre-ouvrante.jpg")],
    audience: "client",
  },
  {
    body: `🧰 Menuisiers : répondez aux demandes en un clic

1. Ouvrez l'onglet « Pour vous » : les demandes de votre zone et de vos spécialités arrivent en premier.
2. Touchez « Répondre par un devis » : AluMg prépare le brouillon avec les ouvrages, les mesures et vos tarifs.
3. Ajustez, envoyez. Le client compare les devis et vous recontacte dans la messagerie.

Astuce : complétez votre profil (ville, zones, spécialités, photos de réalisations). Un profil complet reçoit plus de demandes et inspire confiance.`,
    images: [pexels(5691521, "pose-fenetre.jpg"), pexels(5691515, "fixation-fenetre.jpg")],
    audience: "menuisier",
  },
  {
    body: `📏 Astuce : bien prendre vos mesures

Des mesures justes, c'est un devis juste et une pose sans mauvaise surprise.
• Mesurez la largeur à 3 endroits et la hauteur à 3 endroits.
• Gardez la plus petite valeur de chaque.
• Notez en centimètres, de tableau à tableau.

Pas d'outil sous la main ? Choisissez « Je ne connais pas les mesures » dans votre demande : le menuisier viendra prendre les cotes.

🎥 La méthode en vidéo : https://www.youtube.com/watch?v=W_l6skGq4GU`,
    images: [drawing(MEASURE, "bien-mesurer.png"), pexels(17419794, "metre-ruban.jpg")],
    audience: "client",
  },
  {
    body: `📝 Tuto : publier votre demande de devis

1. En haut du fil, décrivez votre besoin dans « Votre demande de devis ».
2. Ajoutez vos ouvrages : fenêtre, porte, volet, garde-corps, naco… avec les mesures si vous les avez (même approximatives).
3. Joignez une ou deux photos de l'endroit : le menuisier comprend tout de suite.
4. Indiquez votre ville, puis touchez « Publier la demande ».

Les menuisiers de votre zone vous envoient leurs devis. Vous comparez le prix, les avis et le délai, puis vous choisissez. C'est gratuit et sans engagement.`,
    images: [drawing(STEPS, "demande-en-3-etapes.png")],
    audience: "client",
  },
  {
    body: `🤝 Menuisiers et clients réunis

Sur AluMg, le devis ne s'arrête pas à l'envoi : le suivi est partagé.
• Le client ouvre le devis, l'accepte ou demande une modification ouvrage par ouvrage.
• Le menuisier répond dans la même conversation et renvoie le devis corrigé.
• Une fois accepté, l'avancement du chantier est visible des deux côtés.

Des devis clairs, un seul fil de discussion, pas de papiers perdus.`,
    images: [local("public/marketing/client-quote-light.webp", "suivi-du-devis.jpg"), local("public/marketing/pro-dashboard-light.webp", "tableau-de-bord.jpg")],
  },
  {
    body: `📱 Apk AluMg Devis : maimaim-poana ho an'ny menuisier

Fanaovana devis avy hatrany, na tsy misy internet aza : efa ao anatin'ny application ny profilés sy accessoires rehetra ilainao.
• Devis PDF misy ny logo-nao, alefa amin'ny WhatsApp.
• Kajy ny barre sy ny fanapahana (plan de coupe).
• Misy version web ihany koa.

Alaivo ao amin'ny pejy « Télécharger » ny application. Fanontaniana ? 034 61 430 66 (WhatsApp).`,
    images: [local("public/marketing/pro-quote-light.webp", "apk-alumg-devis.jpg")],
    audience: "menuisier",
  },
  {
    body: `👋 Tongasoa ! Bienvenue sur le fil AluMg

Ici, les particuliers et les entreprises publient leurs projets de menuiserie aluminium : fenêtres, baies coulissantes, portes, volets roulants, garde-corps, cloisons vitrées, naco…

Les menuisiers aluminium de Madagascar y répondent par un devis détaillé, au prix du marché local.

✅ Pour vous, client : une demande, plusieurs devis à comparer.
✅ Pour vous, menuisier : de vrais chantiers près de chez vous.

Suivez nos tutos juste en dessous, et à vous la première demande ! 💪`,
    images: [pexels(5691548, "menuisier-aluminium.jpg")],
  },
];

async function asJpeg(img: Img) {
  const raw = await img.load();
  const png = img.name.endsWith(".png");
  const out = png
    ? await sharp(raw, { density: 144 }).resize(1200).png({ compressionLevel: 9, palette: true }).toBuffer()
    : await sharp(raw).rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  return { name: img.name, mime: png ? "image/png" : "image/jpeg", size: out.length, data: out.toString("base64") };
}

async function main() {
  const db = await getDb();
  let [author] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, EMAIL));
  if (!author) {
    const mark = await sharp(readFileSync("public/brand/mark.svg"), { density: 600 }).resize(96, 96).flatten({ background: "#fff" }).extend({ top: 16, bottom: 16, left: 16, right: 16, background: "#fff" }).png().toBuffer();
    [author] = await db
      .insert(schema.users)
      .values({ email: EMAIL, name: NAME, role: "admin", passwordHash: await hashPassword(randomBytes(24).toString("base64url")), emailVerifiedAt: new Date(), avatar: `data:image/png;base64,${mark.toString("base64")}` })
      .returning({ id: schema.users.id });
    console.log("Compte « AluMg » créé");
  }
  const start = Date.now() - POSTS.length * 3 * 3_600_000; // un message toutes les 3 heures, le dernier il y a 3 heures
  for (const [i, p] of POSTS.entries()) {
    const title = p.body.split("\n")[0];
    const [done] = await db.select({ id: schema.posts.id }).from(schema.posts).where(and(eq(schema.posts.authorId, author.id), eq(schema.posts.body, p.body)));
    if (done) { console.log("déjà publié :", title); continue; }
    const files = await Promise.all(p.images.map(asJpeg));
    const [post] = await db.insert(schema.posts).values({ authorId: author.id, body: p.body, city: "Madagascar", audience: p.audience ?? "all", createdAt: new Date(start + i * 3 * 3_600_000) }).returning({ id: schema.posts.id });
    if (files.length) await db.insert(schema.postAttachments).values(files.map((f) => ({ postId: post.id, ...f })));
    console.log("publié :", title, files.length ? `(${files.map((f) => `${f.name} ${Math.round(f.size / 1024)} ko`).join(", ")})` : "");
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
