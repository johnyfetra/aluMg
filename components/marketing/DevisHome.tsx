"use client";
import { ArrowRight, ChevronDown, MessageCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import Viewer3DLoader from "@/components/Viewer3DLoader";
import { lineOf, patchLine, workLabel } from "@/components/quote/WorkPicker";
import { mobileOs } from "@/lib/appVersion";
import { useI18n } from "@/lib/i18n";
import { devisCopy } from "@/lib/marketing-devis";
import { CW_SYSTEMS, DEFAULT_SETTINGS, type Line, type WorkType } from "@/lib/model";
import { supportUrl } from "@/lib/support";
import { BlueprintGrid, CasementElevation, CornerBracket, LouvreDetail, MiterCorner, ShutterDetail, SlidingElevation } from "./Decor";
import Reveal from "./Reveal";

// Accueil centré sur l'application AluMg Devis : le problème du menuisier (devis rapide, imprimable, 3D), puis le téléchargement.
// Même grammaire que l'ancien accueil (MarketingHome, gardé pour la future partie client) : sections numérotées, filets fins, orange réservé à l'action.
const APK = "/downloads/AluMg-Devis.apk";
const DEMO_WORKS: WorkType[] = ["fenetre", "porte", "naco", "roulant", "mur-rideau"];
// Mur-rideau de démonstration : celui que crée l'éditeur (VEC, antélio bleu), trames standard de 1,20 × 1,50 m, sans cote à saisir ;
// configuration minimale : système, couleur du profilé, nombre de trames en largeur et en hauteur, nombre de fenêtres à soufflet.
const CW_W = 1200;
const CW_H = 1500;
// ordre d'ajout des soufflets : rang du haut d'abord, du milieu vers les bords, comme sur une façade réelle
const cwOrder = (cols: number, rows: number) =>
  Array.from({ length: rows }, (_, r) => [...Array(cols).keys()].sort((a, b) => Math.abs(a - (cols - 1) / 2) - Math.abs(b - (cols - 1) / 2) || a - b).map((c) => r * cols + c)).flat();

function Count({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-medium">{label}</span>
      <div className="flex items-center overflow-hidden rounded-full border border-line">
        <button type="button" aria-label={`${label} −`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-9 place-items-center text-lg hover:bg-surface-2 disabled:opacity-40">−</button>
        <output aria-live="polite" className="w-8 text-center font-semibold tabular-nums">{value}</output>
        <button type="button" aria-label={`${label} +`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-9 place-items-center text-lg hover:bg-surface-2 disabled:opacity-40">+</button>
      </div>
    </div>
  );
}

// Décor : un dessin technique par section, même règle sur toutes les tailles d'écran.
// Téléphone et tablette : dans le coin haut droit, pâle, sous le texte. Grand écran : dans la colonne gauche restée vide sous le numéro de section.
const DRAWING = "draw pointer-events-none absolute right-5 top-6 -z-10 w-20 text-ink opacity-[.13] sm:right-8 sm:w-28 lg:left-12 lg:right-auto lg:top-32 lg:w-44 lg:opacity-[.18]";

function SectionHead({ n, label, title, intro }: { n: string; label: string; title: string; intro?: string }) {
  return (
    <Reveal stagger className="rule-draw grid gap-6 pt-6 lg:grid-cols-12 lg:gap-10">
      <p className="flex items-center gap-3 text-sm font-medium text-muted lg:col-span-3"><span className="repere text-ink">{n}</span>{label}</p>
      <div className="lg:col-span-9">
        <h2 className="max-w-3xl text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">{title}</h2>
        {intro && <p className="mt-5 max-w-xl leading-7 text-muted">{intro}</p>}
      </div>
    </Reveal>
  );
}

// Logos Android et Apple (Simple Icons, CC0) : lucide n'a pas de logos de marque.
const ANDROID = "M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177C2.8987 12.176.452 14.772 0 18.9902h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zM7.207 13.5273c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z";
const APPLE = "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";
const Logo = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width={18} height={18} fill="currentColor" aria-hidden><path d={d} /></svg>;

// Android : l'APK du site. iPhone : pas encore publié, le bouton demande à être prévenu sur WhatsApp.
// Téléphone reconnu : seul son bouton reste ; ordinateur (et prérendu) : les deux.
const noop = () => () => {};
const useOs = () => useSyncExternalStore(noop, () => mobileOs(navigator.userAgent, navigator.maxTouchPoints), () => null);
function DownloadButtons() {
  const { locale } = useI18n(); const c = devisCopy[locale];
  const os = useOs();
  return (
    <div className="flex flex-wrap items-center gap-3">
      {os !== "ios" && <a href={APK} download className="btn-accent !min-h-12 flex-1 justify-center whitespace-nowrap !rounded-full !px-5 sm:flex-none sm:!px-6"><Logo d={ANDROID} />{c.download}</a>}
      {os !== "android" && <a href={supportUrl(c.iphoneMsg)} target="_blank" rel="noopener" className="btn-secondary !min-h-12 flex-1 justify-center whitespace-nowrap !rounded-full !px-5 sm:flex-none sm:!px-6"><Logo d={APPLE} />{c.iphone}</a>}
    </div>
  );
}

// Trois idées en colonnes, sous l'en-tête de section : posées une à une, chaque filet tiré avant son texte.
function Points({ items }: { items: [string, string][] }) {
  return (
    <Reveal as="dl" stagger className="mt-10 grid gap-8 sm:mt-12 md:grid-cols-3 md:gap-6 lg:ml-[calc(25%+0.625rem)] lg:gap-10">
      {items.map(([k, v]) => (
        <div key={k} className="rule-draw rule-ink pt-5"><dt className="text-lg font-semibold">{k}</dt><dd className="mt-2 text-[15px] leading-7 text-muted">{v}</dd></div>
      ))}
    </Reveal>
  );
}

// La vraie vue 3D de l'application, sur un ouvrage par défaut au choix.
function Demo3D() {
  const { t, locale } = useI18n(); const c = devisCopy[locale];
  const [work, setWork] = useState<WorkType>("fenetre");
  // three.js (~1 Mo) chargé seulement quand la section approche de l'écran : l'accueil s'ouvre vite même en 3G
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  // téléphone : vue compacte (le canvas capte le doigt, une vue haute empêcherait de faire défiler la page)
  const [compact, setCompact] = useState(false);
  // ouvrage construit seulement côté navigateur : son identifiant aléatoire (crypto.randomUUID) bloquerait le prérendu de l'accueil
  const [vents, setVents] = useState(1);
  const [grid, setGrid] = useState({ cols: 3, rows: 2 });
  const [cw, setCw] = useState<Partial<Line>>({}); // système et couleur choisis pour le mur-rideau
  const base = useMemo(() => {
    if (!near) return null;
    const l = lineOf(work, DEFAULT_SETTINGS);
    if (work !== "mur-rideau") return l;
    const { cols, rows } = grid;
    return patchLine(l, { ...cw, leaves: cols, rows, width: cols * CW_W, height: rows * CW_H, cwVents: cwOrder(cols, rows).slice(0, Math.min(vents, cols * rows)) }, DEFAULT_SETTINGS);
  }, [near, work, vents, cw, grid]);
  // réglages faits dans la vue (ouverture, taille standard, couleur) : gardés tant qu'on reste sur le même type d'ouvrage
  const [edited, setEdited] = useState<{ work: WorkType; line: Line } | null>(null);
  const line = edited?.work === work ? edited.line : base;
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setCompact(matchMedia("(max-width: 639px)").matches);
      setNear(true);
    }, { rootMargin: "600px" });
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={box} className="mt-10 sm:mt-12 lg:ml-[calc(25%+0.625rem)]">
      {/* téléphone : une seule rangée qui défile, comme les réglages sous la vue */}
      <div role="group" aria-label={c.threeLabel} className="no-scrollbar mb-3 flex gap-2 overflow-x-auto overscroll-x-contain pr-6 [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] sm:mb-4 sm:flex-wrap sm:overflow-visible sm:pr-0 sm:[mask-image:none]">
        {DEMO_WORKS.map((w) => (
          <button key={w} type="button" aria-pressed={w === work} onClick={() => setWork(w)} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-[13px] font-medium sm:px-4 sm:py-2 sm:text-sm transition-colors hover:border-ink aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">{workLabel(w, t)}</button>
        ))}
      </div>
      {/* la vue arrive en douceur */}
      <Reveal variant="scale" className="relative">
        {line ? <Viewer3DLoader key={work === "mur-rideau" ? `${work}-${grid.cols}x${grid.rows}` : work /* nouvelle grille : la vue se recrée et recadre la façade */} line={line} compact={compact} presets workPicker={work === "mur-rideau" ? "finish" : true} initialOpen={work === "mur-rideau" ? 0.45 : 0} /* soufflets entrouverts : on les distingue des trames fixes */ onChange={(p) => (work === "mur-rideau" ? setCw((x) => ({ ...x, ...p })) : setEdited({ work, line: patchLine(line, p, DEFAULT_SETTINGS) }))} /> : <div className="h-[min(240px,30vh)] rounded-xl bg-surface-2 sm:h-[440px]" aria-hidden />}
      </Reveal>
      {work === "mur-rideau" && (
        // pas de cote à saisir : des trames standard, on choisit seulement combien
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <div role="group" aria-label={t("editor.cwSystem")} className="flex gap-1.5">
            {CW_SYSTEMS.map((x) => (
              <button key={x} type="button" aria-pressed={(line?.cwSystem ?? "vec") === x} onClick={() => setCw((p) => ({ ...p, cwSystem: x }))} className="min-h-9 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">
                {t(`cw.${x}`).charAt(0).toUpperCase() + t(`cw.${x}`).slice(1)}
              </button>
            ))}
          </div>
          <Count label={t("editor.cwCols")} value={grid.cols} min={1} max={8} onChange={(cols) => setGrid((g) => ({ ...g, cols }))} />
          <Count label={t("editor.cwRows")} value={grid.rows} min={1} max={4} onChange={(rows) => setGrid((g) => ({ ...g, rows }))} />
          <Count label={c.cwVents} value={Math.min(vents, grid.cols * grid.rows)} min={0} max={grid.cols * grid.rows} onChange={setVents} />
        </div>
      )}
      <p className="mt-3 text-sm text-muted">{c.threeHint}</p>
    </div>
  );
}

export default function DevisHome() {
  const { t, locale } = useI18n(); const c = devisCopy[locale];
  const ios = useOs() === "ios"; // l'APK ne sert à rien sur iPhone : ni sa version ni son empreinte
  const faq = [[c.q1, c.a1], [c.q2, c.a2], [c.q3, c.a3], [c.q4, c.a4]];
  return (
    <div className="home overflow-x-clip">
      <section className="public-container relative isolate pb-16 pt-10 sm:pt-16 lg:pb-24" aria-labelledby="home-title">
        <BlueprintGrid className="-z-10 text-ink opacity-[.05]" />
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-10">
          <div className="lg:col-span-7">
            <p className="hero-in text-sm font-medium text-muted">{c.eyebrow}</p>
            {/* le titre se déroule comme un volet roulant, ligne après ligne */}
            <h1 id="home-title" className="mt-5 text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1] tracking-[-0.045em]"><span className="hero-roll block" style={{ "--d": "120ms" } as CSSProperties}>{c.title}</span> <span className="hero-roll block text-muted" style={{ "--d": "300ms" } as CSSProperties}>{c.titleEnd}</span></h1>
          </div>
          <div className="hero-in lg:col-span-5 lg:pb-2" style={{ "--d": "480ms" } as CSSProperties}>
            <p className="max-w-md leading-7 text-muted">{c.intro}</p>
            <div className="mt-7"><DownloadButtons /></div>
            <a href="#3d" className="mt-4 inline-flex items-center gap-1.5 font-semibold text-ink underline-offset-4 hover:underline">{c.see3d}<ArrowRight size={16} aria-hidden /></a>
            {!ios && <p className="mt-3 text-sm text-muted">{c.meta}</p>}
          </div>
        </div>
        {/* la photo s'ouvre comme une baie coulissante, puis se pose */}
        <figure className="hero-bay mt-12 overflow-hidden rounded-2xl sm:mt-16">
          <picture>
            <source media="(max-width: 640px)" srcSet="/brand/hero-baie-mobile.webp" />
            <img src="/brand/hero-baie.webp" alt={c.heroAlt} width={2000} height={1335} fetchPriority="high" decoding="async" className="hero-settle aspect-[4/3] w-full rounded-2xl object-cover sm:aspect-[21/9]" />
          </picture>
        </figure>
      </section>

      <section id="fonctions" className="public-container relative isolate scroll-mt-28 pb-20 sm:pb-28">
        <CasementElevation className={DRAWING} />
        <SectionHead n="01" label={c.problemLabel} title={c.problemTitle} intro={c.problemIntro} />
        <Points items={[[c.f1, c.f1d], [c.f2, c.f2d], [c.f3, c.f3d]]} />
      </section>

      <section id="3d" className="public-container relative isolate scroll-mt-28 pb-20 sm:pb-28">
        <SectionHead n="02" label={c.threeLabel} title={c.threeTitle} intro={c.threeIntro} />
        <Demo3D />
      </section>

      <section className="public-container relative isolate pb-20 sm:pb-28">
        <LouvreDetail className={DRAWING} />
        <SectionHead n="03" label={c.offlineLabel} title={c.offlineTitle} />
        <Points items={[[c.o1, c.o1d], [c.o2, c.o2d], [c.o3, c.o3d]]} />
      </section>

      <section id="tarif" className="cv relative isolate scroll-mt-28 overflow-hidden bg-(--side-bg-2) text-white">
        <BlueprintGrid className="-z-10 text-white opacity-[.05]" />
        <SlidingElevation className="pointer-events-none absolute -bottom-4 right-3 -z-10 w-36 text-white opacity-15 sm:right-8 sm:w-52 lg:right-12 lg:w-72" />
        <div className="public-container py-20 sm:py-28">
          <Reveal stagger className="rule-draw rule-light grid gap-6 pt-6 lg:grid-cols-12 lg:gap-10">
            <p className="flex items-center gap-3 text-sm font-medium text-white/70 lg:col-span-3"><span className="repere text-white">04</span>{c.priceLabel}</p>
            <div className="lg:col-span-9">
              <h2 className="max-w-3xl text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">{c.priceTitle}</h2>
              <p className="mt-5 max-w-xl leading-7 text-white/75">{c.priceText}</p>
              <div className="mt-8"><DownloadButtons /></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section id="telecharger" className="public-container relative isolate scroll-mt-28 py-20 sm:py-28">
        <MiterCorner className={DRAWING} />
        <SectionHead n="05" label={c.installLabel} title={c.installTitle} />
        <Reveal as="ol" stagger className="mt-10 grid gap-8 sm:mt-12 md:grid-cols-3 md:gap-6 lg:ml-[calc(25%+0.625rem)] lg:gap-10">
          {[[c.s1, c.s1d], [c.s2, c.s2d], [c.s3, c.s3d]].map(([title, desc], i) => (
            <li key={title} className="rule-draw rule-ink pt-5">
              <span className="text-sm tabular-nums text-muted">0{i + 1}</span>
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-muted">{desc}</p>
            </li>
          ))}
        </Reveal>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 lg:ml-[calc(25%+0.625rem)]">
          <DownloadButtons />
          {!ios && <span className="text-sm text-muted">{c.meta}</span>}
          {!ios && <a href={`${APK}.sha256`} className="text-xs text-muted underline underline-offset-2 hover:text-ink">{c.hash}</a>}
        </div>
      </section>

      <section className="faq public-container relative isolate pb-20 sm:pb-28">
        <ShutterDetail className={DRAWING} />
        <SectionHead n="06" label={c.faqLabel} title={c.faqTitle} />
        <Reveal stagger className="rule-draw mt-12 lg:ml-[calc(25%+0.625rem)]">
          {faq.map(([q, a]) => (
            <details key={q} className="group border-b border-line">
              <summary className="flex list-none items-center gap-4 py-5 font-medium [&::-webkit-details-marker]:hidden">
                <span className="flex-1 group-hover:text-primary">{q}</span>
                <ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
              </summary>
              <p className="pb-6 text-[15px] leading-7 text-muted">{a}</p>
            </details>
          ))}
        </Reveal>
      </section>

      {/* histoire du fondateur : une phrase visible, le récit replié (cote d'années) ne s'ouvre qu'à la demande */}
      <section id="fondateur" className="faq public-container relative isolate scroll-mt-28 pb-20 sm:pb-28">
        <SectionHead n="07" label={c.founderLabel} title={c.founderTitle} intro={c.founderIntro} />
        <Reveal className="rule-draw mt-10 lg:ml-[calc(25%+0.625rem)]">
          <details className="group border-b border-line">
            <summary className="flex list-none items-center gap-4 py-5 font-medium [&::-webkit-details-marker]:hidden">
              <span className="flex-1 group-hover:text-primary">{c.founderMore}</span>
              <ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
            </summary>
            <ol className="founder-cote mb-8 mt-2 space-y-8">
              {c.founderSteps.map(([when, text]) => (
                <li key={when} className="relative pl-8">
                  <span className="block text-sm font-semibold tabular-nums text-ink">{when}</span>
                  <p className="mt-1.5 max-w-2xl text-[15px] leading-7 text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </details>
        </Reveal>
      </section>

      <section className="public-container relative isolate pb-20 sm:pb-28">
        <CornerBracket className="pointer-events-none absolute right-5 top-4 -z-10 w-16 text-ink opacity-[.15] sm:right-8 sm:w-20 lg:right-12 lg:top-0 lg:w-28" />
        <Reveal stagger className="rule-draw grid gap-8 pt-10 lg:grid-cols-12 lg:items-end">
          <h2 className="text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-5xl lg:col-span-7">{c.finalTitle}</h2>
          <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
            <DownloadButtons />
            <a href={supportUrl(t("support.msg"))} target="_blank" rel="noopener" className="btn-secondary !min-h-12 !rounded-full !px-6"><MessageCircle size={17} aria-hidden />{c.help}</a>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
