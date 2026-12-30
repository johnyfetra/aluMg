"use client";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";
import Link from "next/link";
import type { T } from "@/lib/i18n";
import { BIO_MIN, type ProfileGap, profileGaps } from "@/lib/profile-check";

type Item = { key: ProfileGap | "zones" | "year" | "works"; done: boolean; target: string; detail?: string };

// Ce qui manque au profil, une étape à la fois : pourquoi c'est utile, comment le remplir, et un bouton qui mène au champ.
// Les étapes exigées pour paraître dans la recherche des clients (lib/profile-check.ts) passent en premier et sont signalées ;
// les autres (zones, année, réalisations) sont facultatives : elles ne bloquent ni la recherche ni la réponse à une demande.
export default function ProfileChecklist({ p, works, t }: { p: { logo: string; bio: string; city: string; specialties: readonly string[]; zones: readonly string[]; sinceYear: number | null }; works: number; t: T }) {
  const bio = p.bio.trim().length;
  const required = new Set<string>(profileGaps({ logo: "", bio: "", city: "", specialties: [] }));
  const items: Item[] = [
    { key: "logo", done: !!p.logo, target: "pp-logo" },
    { key: "city", done: !!p.city.trim(), target: "pp-city" },
    { key: "specialties", done: p.specialties.length > 0, target: "pp-specialties" },
    { key: "bio", done: bio >= BIO_MIN, target: "pp-bio", detail: bio < BIO_MIN ? t("pp.bioCount").replace("{n}", String(bio)).replace("{min}", String(BIO_MIN)) : undefined },
    { key: "zones", done: p.zones.length > 0, target: "pp-zones" },
    { key: "year", done: p.sinceYear !== null, target: "pp-since" },
    { key: "works", done: works > 0, target: "/realisations" },
  ];
  const done = items.filter((i) => i.done).length;
  const pct = Math.round((done / items.length) * 100);
  const missing = items.filter((i) => !i.done).sort((a, b) => Number(required.has(b.key)) - Number(required.has(a.key)));
  const focus = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    (el?.matches("input, textarea") ? el : el?.querySelector<HTMLElement>("input, textarea, button"))?.focus({ preventScroll: true });
  };

  return (
    <section className="card max-w-3xl space-y-3" aria-labelledby="h-check">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="h-check" className="text-base font-semibold">{t("pp.complete")} {pct} %</h2>
        <span className="text-sm text-muted">{t("pp.stepsDone").replace("{n}", String(done)).replace("{total}", String(items.length))}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-labelledby="h-check">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      {missing.length === 0 ? (
        <p className="flex items-center gap-2 text-sm font-medium text-ok"><CheckCircle2 size={18} aria-hidden />{t("pp.allDone")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {missing.map((i) => {
            const action = <>{t("pp.fix")}<ChevronRight size={15} aria-hidden /></>;
            return (
              <li key={i.key} className="flex items-start gap-3 py-2.5">
                <Circle size={18} aria-hidden className={`mt-0.5 shrink-0 ${required.has(i.key) ? "text-warn" : "text-muted"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {t(`pp.step.${i.key}`)}
                    {required.has(i.key) ? <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-semibold">{t("pp.neededSearch")}</span> : <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">{t("pp.optional")}</span>}
                  </span>
                  <span className="block text-sm text-muted">{t(`pp.tip.${i.key}`)}</span>
                  {i.detail && <span className="block text-xs font-medium text-warn">{i.detail}</span>}
                </span>
                {i.target.startsWith("/") ? (
                  <Link href={i.target} className="btn-secondary !min-h-9 shrink-0">{action}</Link>
                ) : (
                  <button type="button" className="btn-secondary !min-h-9 shrink-0" onClick={() => focus(i.target)}>{action}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
