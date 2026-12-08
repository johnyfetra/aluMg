"use client";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { marketing } from "@/lib/marketing";
import { useDirectory } from "@/lib/client";
import MenuisierCard from "../MenuisierCard";
import { EmptyState, ErrorState, LoadingState } from "../Feedback";
import ProjectGallery from "./ProjectGallery";
import Reveal from "./Reveal";
import DemoBooking from "./DemoBooking";
import Stats from "./Stats";

// Accueil sobre et éditorial : une seule famille de caractères, des filets fins, de vraies photos et de vraies captures de l'application.
// L'orange ne sert qu'à l'action principale ; aucun effet décoratif (volet, mètre, carrousel) : le contenu porte la page.

const CATEGORIES = ["fenetres", "portes", "baies", "veranda", "garde-corps", "vitrines"] as const;

// En-tête de section : numéro et libellé à gauche, titre et texte à droite, au-dessus d'un filet (grille d'un cahier d'architecte).
function SectionHead({ n, label, title, intro, action }: { n: string; label: string; title: string; intro?: string; action?: React.ReactNode }) {
  return (
    <Reveal variant="fade" className="grid gap-6 border-t border-line pt-6 lg:grid-cols-12 lg:gap-10">
      <p className="text-sm font-medium text-muted lg:col-span-3"><span className="tabular-nums text-ink">{n}</span> <span aria-hidden>—</span> {label}</p>
      <div className="lg:col-span-9">
        <h2 className="max-w-3xl text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">{title}</h2>
        {(intro || action) && <div className="mt-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">{intro && <p className="max-w-xl leading-7 text-muted">{intro}</p>}{action}</div>}
      </div>
    </Reveal>
  );
}

// Capture réelle de l'application, dans la variante du thème actif.
function Screen({ name, alt, className = "" }: { name: string; alt: string; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-line bg-surface shadow-[0_30px_80px_-30px_rgb(11_42_77/0.35)] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/marketing/${name}-light.webp`} alt={alt} width={1500} height={938} loading="lazy" decoding="async" className="dark-hidden block h-auto w-full" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/marketing/${name}-dark.webp`} alt="" aria-hidden width={1500} height={938} loading="lazy" decoding="async" className="dark-shown hidden h-auto w-full" />
    </div>
  );
}

export function FinalCta() {
  const { locale } = useI18n(); const c = marketing[locale];
  return (
    <section className="public-container py-20 sm:py-28">
      <div className="grid gap-8 border-t border-line pt-10 lg:grid-cols-12 lg:items-end">
        <h2 className="text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-5xl lg:col-span-7">{c.finalTitle}</h2>
        <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
          <Link href="/menuisiers" className="btn-accent !min-h-12 !rounded-full !px-6">{c.find}<ArrowRight size={17} aria-hidden /></Link>
          <Link href="/inscription?role=menuisier" className="btn-secondary !min-h-12 !rounded-full !px-6">{c.pro}</Link>
        </div>
      </div>
    </section>
  );
}

// Questions / réponses : une colonne par public, ouverture native sans JS.
function Faq() {
  const { locale } = useI18n(); const c = marketing[locale];
  const cols = [[c.faqClient, [[c.cq1, c.ca1], [c.cq2, c.ca2], [c.cq3, c.ca3], [c.cq4, c.ca4]]], [c.faqPro, [[c.pq1, c.pa1], [c.pq2, c.pa2], [c.pq3, c.pa3]]]] as const;
  return (
    <section className="faq public-container py-20 sm:py-28" aria-labelledby="faq-title">
      <SectionHead n="06" label="FAQ" title={c.faq} intro={c.faqIntro} />
      <div className="mt-12 grid gap-12 lg:grid-cols-12 lg:gap-10">
        {cols.map(([who, qs], k) => (
          <div key={who} className={k === 0 ? "lg:col-span-5 lg:col-start-4" : "lg:col-span-4"}>
            <h3 className="text-sm font-semibold text-muted">{who}</h3>
            <div className="mt-3 border-t border-line">
              {qs.map(([q, a]) => (
                <details key={q} className="group border-b border-line">
                  <summary className="flex list-none items-center gap-4 py-5 font-medium [&::-webkit-details-marker]:hidden">
                    <span className="flex-1 group-hover:text-primary">{q}</span>
                    <ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
                  </summary>
                  <p className="pb-6 text-[15px] leading-7 text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function MarketingHome() {
  const { t, locale } = useI18n(); const c = marketing[locale];
  const { data, error, isLoading, mutate } = useDirectory({ limit: "3" }); // la page n'affiche que trois menuisiers : on n'en demande pas plus
  return (
    <div className="home">
      {/* Accueil : la promesse et les deux parcours (client d'abord), puis une vraie photo de baie en pleine largeur */}
      <section className="public-container pb-16 pt-10 sm:pt-16 lg:pb-24" aria-labelledby="home-title">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-10">
          <div className="lg:col-span-7">
            <p className="text-sm font-medium text-muted">{c.eyebrow}</p>
            <h1 id="home-title" className="mt-5 text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1] tracking-[-0.045em]">{c.title} <span className="block text-muted">{c.titleEnd}</span></h1>
          </div>
          <div className="lg:col-span-5 lg:pb-2">
            <p className="max-w-md leading-7 text-muted">{c.intro}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link href="/menuisiers" className="btn-accent !min-h-12 !rounded-full !px-6">{c.find}<ArrowRight size={17} aria-hidden /></Link>
              <Link href="/inscription?role=menuisier" className="inline-flex items-center gap-1.5 font-semibold text-ink underline-offset-4 hover:underline">{c.pro}<ArrowUpRight size={16} aria-hidden /></Link>
            </div>
          </div>
        </div>
        <figure className="mt-12 sm:mt-16">
          <picture>
            <source media="(max-width: 640px)" srcSet="/brand/hero-baie-mobile.webp" />
            <img src="/brand/hero-baie.webp" alt={c.heroAlt} width={2000} height={1335} fetchPriority="high" decoding="async" className="aspect-[4/3] w-full rounded-2xl object-cover sm:aspect-[21/9]" />
          </picture>
        </figure>
        <div className="mt-8"><Stats /></div>
      </section>

      {/* Comment ça marche : trois étapes en colonnes, sans décor */}
      <section id="suite" className="public-container scroll-mt-28 pb-20 sm:pb-28" aria-labelledby="how-title">
        <SectionHead n="01" label={c.howEyebrow} title={c.stepsTitle} />
        <Reveal as="ol" stagger className="mt-12 grid gap-10 sm:grid-cols-3 lg:ml-[calc(25%+0.625rem)] lg:gap-10">
          {[[c.step1, c.step1d], [c.step2, c.step2d], [c.step3, c.step3d]].map(([title, desc], i) => (
            <li key={title} className="border-t border-ink pt-5">
              <span className="text-sm tabular-nums text-muted">0{i + 1}</span>
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-muted">{desc}</p>
            </li>
          ))}
        </Reveal>
      </section>

      {/* Le devis reçu par le client : la capture réelle, et ce qu'elle contient */}
      <section className="public-container pb-20 sm:pb-28" aria-labelledby="quote-title">
        <SectionHead n="02" label={c.appEyebrow} title={c.appTitle} intro={c.appIntro} action={<Link href="/application" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">{c.discover}<ArrowRight size={16} aria-hidden /></Link>} />
        <Reveal variant="fade" className="mt-12"><Screen name="client-quote" alt={c.cap3} /></Reveal>
        <dl className="mt-10 grid gap-8 sm:grid-cols-3 lg:ml-[calc(25%+0.625rem)]">
          {[[c.details, c.detailsText], [c.documents, c.documentsText], [c.discussion, c.discussionText]].map(([k, v]) => (
            <div key={k}><dt className="font-semibold">{k}</dt><dd className="mt-2 text-[15px] leading-7 text-muted">{v}</dd></div>
          ))}
        </dl>
      </section>

      {/* Réalisations : l'ouvrage cherché en un geste, puis les photos publiées */}
      <section id="savoir-faire" className="cv public-container scroll-mt-28 pb-20 sm:pb-28">
        <SectionHead n="03" label={c.projectsEyebrow} title={c.projectsTitle} intro={c.projectsIntro} action={<Link href="/realisations-menuiserie" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">{c.projectsLink}<ArrowRight size={16} aria-hidden /></Link>} />
        <nav aria-label={c.pickTitle} className="mt-10 flex flex-wrap gap-2 lg:ml-[calc(25%+0.625rem)]">
          {CATEGORIES.map((k) => <Link key={k} href={`/realisations-menuiserie?category=${k}`} className="rounded-full border border-line px-4 py-2 text-sm font-medium transition-colors hover:border-ink">{t(`spec.${k}`)}</Link>)}
        </nav>
        <div className="mt-10"><Suspense><ProjectGallery limit={6} /></Suspense></div>
      </section>

      {/* Menuisiers */}
      <section className="cv public-container pb-20 sm:pb-28">
        <SectionHead n="04" label={c.joiners} title={c.peopleTitle} intro={c.peopleIntro} action={<Link href="/menuisiers" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">{c.all}<ArrowRight size={16} aria-hidden /></Link>} />
        <div className="mt-10">{error ? <ErrorState retry={() => { void mutate(); }} /> : isLoading ? <LoadingState /> : !data?.length ? <EmptyState message={c.peopleEmpty}><Link href="/inscription?role=menuisier" className="btn-primary">{c.pro}</Link></EmptyState> : <Reveal stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{data.slice(0, 3).map((m) => <MenuisierCard key={m.slug} m={m} />)}</Reveal>}</div>
      </section>

      {/* Menuisiers professionnels : un seul bloc, l'outil réel et ce qu'il calcule */}
      <section id="application" className="cv scroll-mt-28 bg-(--side-bg-2) text-white">
        <div className="public-container py-20 sm:py-28">
          <div className="grid gap-6 border-t border-white/20 pt-6 lg:grid-cols-12 lg:gap-10">
            <p className="text-sm font-medium text-white/70 lg:col-span-3"><span className="text-white">05</span> <span aria-hidden>—</span> {c.appleEyebrow}</p>
            <div className="lg:col-span-9">
              <h2 className="max-w-3xl text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[2.75rem]">{c.appleTitle}</h2>
              <p className="mt-5 max-w-xl leading-7 text-white/75">{c.appleRead}</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href="/inscription?role=menuisier" className="btn-accent !min-h-12 !rounded-full !px-6">{c.start}<ArrowRight size={17} aria-hidden /></Link>
                <Link href="/#demo" className="inline-flex items-center gap-1.5 font-semibold text-white underline-offset-4 hover:underline">{c.demoHero}<ArrowRight size={16} aria-hidden /></Link>
                <Link href="/telecharger" className="inline-flex items-center gap-1.5 font-semibold text-white/80 underline-offset-4 hover:text-white hover:underline">{c.trialButton}<ArrowUpRight size={16} aria-hidden /></Link>
              </div>
            </div>
          </div>
          <Reveal variant="fade" className="mt-14"><Screen name="pro-quote" alt={c.cap2} className="!border-white/15" /></Reveal>
          <dl className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {[[c.bento1t, c.bento1d], [c.bento2t, c.bento2d], [c.bento3t, c.bento3d], [c.bento4t, c.bento4d]].map(([k, v]) => (
              <div key={k} className="border-t border-white/20 pt-5"><dt className="font-semibold">{k}</dt><dd className="mt-2 text-[15px] leading-7 text-white/70">{v}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <DemoBooking />
      <Faq />
      <FinalCta />
    </div>
  );
}
