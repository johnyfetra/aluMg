"use client";
import { BadgeCheck, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar, Field } from "@/components/ui";
import { ShowcaseTabs } from "@/components/SectionTabs";
import FileDrop from "@/components/FileDrop";
import { ApiError, usePortfolio, useProfile } from "@/lib/client";
import { fileToDataUrl } from "@/lib/image";
import { useI18n } from "@/lib/i18n";
import ProfileChecklist from "@/components/profile/ProfileChecklist";
import { MG_REGIONS } from "@/lib/mg-regions";
import { BIO_MIN, GAP_LABEL, profileGaps } from "@/lib/profile-check";
import { SPECIALTIES } from "@/lib/model";
import type { Profile } from "@/lib/profiles";
import { errorText } from "@/lib/errors";

export default function PublicProfilePage() {
  const { profile } = useProfile();
  return profile ? <Form initial={profile} /> : null;
}

function Form({ initial }: { initial: Profile }) {
  const { t } = useI18n();
  const { save } = useProfile();
  const works = usePortfolio().items?.length ?? 0;
  const [p, setP] = useState(initial);
  const [zonesText, setZonesText] = useState(initial.zones.join(", "));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (patch: Partial<Profile>) => setP((cur) => ({ ...cur, ...patch }));
  const setZones = (text: string) => { setZonesText(text); set({ zones: text.split(",").map((z) => z.trim()).filter(Boolean).slice(0, 10) }); };

  const hidden = profileGaps(p); // ce qui manque pour paraître dans la recherche des clients

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { verified, ...input } = p;
      void verified;
      const saved = await save(input);
      setP(saved);
      setMsg({ ok: true, text: t("pp.saved") });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError && err.code === "incomplete" ? t("pp.incomplete") : err instanceof ApiError && err.code === "invalid_body" ? t("pp.invalid") : errorText(err, t) });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <ShowcaseTabs current="profil" t={t} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("pp.title")}</h1>
        <div className="flex flex-wrap gap-2">
          {p.published && (
            <Link href={`/menuisiers/${p.slug}`} target="_blank" className="btn-secondary">
              <ExternalLink size={16} aria-hidden />
              {t("pp.view")}
            </Link>
          )}
          <button type="submit" className="btn-primary">
            {t("common.save")}
          </button>
        </div>
      </div>
      <p className="max-w-3xl text-sm text-muted">{t("pp.hint")}</p>
      <ProfileChecklist p={p} works={works} t={t} />
      {hidden.length > 0 && <p className="max-w-3xl rounded-xl bg-warn/15 px-3 py-2 text-sm font-medium">{t("pp.hiddenSearch").replace("{list}", hidden.map((g) => t(GAP_LABEL[g])).join(", "))}</p>}
      <p role="status" className={`text-sm font-medium ${msg?.ok ? "text-ok" : "text-danger"}`}>
        {msg?.text}
      </p>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className="card space-y-4" aria-labelledby="h-id">
          <h2 id="h-id" className="text-lg font-semibold">
            {t("pp.identity")}
          </h2>
          <div className="flex items-center gap-4">
            <Avatar name={p.displayName} src={p.logo} size={72} />
            <div className="min-w-0 flex-1 space-y-2">
              <FileDrop id="pp-logo" label={t("settings.logo")} onFile={async (f) => set({ logo: await fileToDataUrl(f, 256) })} />
              {p.logo && (
                <button type="button" className="btn-danger !min-h-9" onClick={() => set({ logo: "" })}>
                  {t("settings.clear")}
                </button>
              )}
            </div>
          </div>
          <Field required htmlFor="pp-name" label={t("pp.displayName")}>
            <input id="pp-name" className="input" required maxLength={120} value={p.displayName} onChange={(e) => set({ displayName: e.target.value })} />
          </Field>
          <Field required={p.published} htmlFor="pp-city" label={t("dir.city")} hint={t("pp.cityHint")}>
            <input id="pp-city" className="input" required={p.published} maxLength={80} value={p.city} onChange={(e) => set({ city: e.target.value })} />
          </Field>
          <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <Field htmlFor="pp-zones" label={t("pp.zones")} hint={t("pp.zonesHint")}>
              <div className="space-y-2">
                <input id="pp-zones" className="input" autoComplete="off" maxLength={400} value={zonesText} onChange={(e) => setZones(e.target.value)} />
                {/* région choisie dans la liste : ajoutée à la suite, sans doublon (10 zones au plus) */}
                <select aria-label={t("pp.addRegion")} className="input" value="" disabled={p.zones.length >= 10} onChange={(e) => e.target.value && setZones([...p.zones.filter((z) => z !== e.target.value), e.target.value].join(", "))}>
                  <option value="">{t("pp.addRegion")}</option>
                  {MG_REGIONS.filter((r) => !p.zones.includes(r)).map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </Field>
            <Field htmlFor="pp-since" label={t("pp.sinceYear")}>
              <input id="pp-since" type="number" className="input" min={1950} max={new Date().getFullYear()} value={p.sinceYear ?? ""} onChange={(e) => set({ sinceYear: e.target.value ? Number(e.target.value) : null })} />
            </Field>
          </div>
          <Field htmlFor="pp-slug" label={t("pp.slug")} hint={`/menuisiers/${p.slug}`}>
            <input id="pp-slug" className="input" pattern="[a-z0-9]+(-[a-z0-9]+)*" minLength={3} maxLength={60} value={p.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} />
          </Field>
        </section>

        <section className="card space-y-4" aria-labelledby="h-pres">
          <h2 id="h-pres" className="text-lg font-semibold">
            {t("pp.presentation")}
          </h2>
          <Field htmlFor="pp-bio" label={t("mp.about")} hint={t("pp.bioCount").replace("{n}", String(p.bio.trim().length)).replace("{min}", String(BIO_MIN))}>
            <textarea id="pp-bio" className="input min-h-36" maxLength={1500} value={p.bio} onChange={(e) => set({ bio: e.target.value })} />
          </Field>
          <fieldset id="pp-specialties">
            <legend className="mb-1 text-sm font-medium">{t("mp.specialties")}</legend>
            <div className="flex flex-wrap gap-x-5">
              {SPECIALTIES.map((s) => (
                <label key={s} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="size-5" checked={p.specialties.includes(s)} onChange={(e) => set({ specialties: e.target.checked ? [...p.specialties, s] : p.specialties.filter((x) => x !== s) })} />
                  {t(`spec.${s}`)}
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="card space-y-3 xl:col-span-2" aria-labelledby="h-pub">
          <h2 id="h-pub" className="text-lg font-semibold">
            {t("pp.visibility")}
          </h2>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input type="checkbox" role="switch" className="size-5" checked={p.published} onChange={(e) => set({ published: e.target.checked })} />
            {t("pp.publish")}
          </label>
          <p className="text-sm text-muted">{t("pp.publishHint")}</p>
          <p className="flex items-center gap-2 text-sm">
            <BadgeCheck size={18} aria-hidden className={p.verified ? "text-ok" : "text-muted"} />
            {p.verified ? t("pp.verifiedYes") : t("pp.verifiedNo")}
          </p>
        </section>
      </div>
    </form>
  );
}
