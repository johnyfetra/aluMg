"use client";
import { cutList, tariffKey } from "@/lib/calc";
import type { T } from "@/lib/i18n";
import type { Line, Settings } from "@/lib/model";
import { rulesOf } from "@/lib/systems";
import { Field } from "../ui";

// Gamme de l'ouvrage : celles du catalogue qui s'appliquent à ce type d'ouvrage, ou les formules génériques.
// Choisir une gamme copie ses règles dans l'ouvrage (le devis ne bouge plus si la gamme change) ; la choisir de nouveau prend sa dernière version.
export default function SystemPicker({ l, settings, t, onChange, id }: { l: Line; settings: Settings; t: T; onChange: (p: Partial<Line>) => void; id: string }) {
  const all = settings.market.systems ?? [];
  const key = tariffKey(l);
  const fits = all.filter((s) => s.applies.includes(key));
  if (!fits.length && !l.sys) return null;
  const current = l.sys ? all.find((s) => s.id === l.sys!.id) : undefined;
  const otherType = !!l.sys && !current?.applies.includes(key);
  const errors = l.sys ? (cutList(l).errors ?? []) : [];
  const pick = (v: string) => {
    const s = all.find((x) => x.id === v);
    onChange(s ? { sys: rulesOf(s), series: s.name.slice(0, 24) } : { sys: undefined });
  };
  return (
    <Field htmlFor={id} label={t("sys.pick")}>
      <select id={id} className="input" value={l.sys?.id ?? ""} onChange={(e) => pick(e.target.value)}>
        <option value="">{t("sys.generic")}</option>
        {l.sys && !fits.some((s) => s.id === l.sys!.id) && <option value={l.sys.id}>{l.sys.name}</option>}
        {fits.map((s) => <option key={s.id} value={s.id}>{s.name}{s.supplier ? ` · ${s.supplier}` : ""}</option>)}
      </select>
      {otherType && <p className="mt-1 text-xs font-medium text-warn">{t("sys.otherType")}</p>}
      {errors.map((e) => <p key={e} role="alert" className="mt-1 text-xs font-medium text-danger">{e}</p>)}
    </Field>
  );
}
