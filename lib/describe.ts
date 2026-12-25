import { cwGrid, cwRef, nacoBlades } from "./calc";
import type { T } from "./i18n";
import type { Category, Line, Opening, TariffKey } from "./model";

export const lineTitle = (l: Line, t: T) => {
  if (l.category === "volet") return `${t(`shutter.${l.shutter}`)} ${t(`control.${l.control}`)}`;
  if (l.category === "garde-corps") return `${t("cat.garde-corps")} ${t(`guard.${l.guard}`)}`;
  if (l.category === "cloison") return `${t("cat.cloison")} ${l.leaves} ${t("editor.panelsWord")}`;
  if (l.category === "mur-rideau") {
    const v = l.cwVents?.length ?? 0;
    return `${t("cat.mur-rideau")} ${t(`cw.${l.cwSystem ?? "vec"}.short`)} ${l.leaves} × ${l.rows ?? 1} ${t("editor.cwWord")}${v ? `, ${v} ${t("editor.cwVentsWord")}` : ""}`;
  }
  return `${t(`cat.${l.category}`)} ${t(`opening.${l.opening}`)}${l.leaves > 1 ? ` ${l.leaves} ${t("editor.leavesWord")}` : ""}`;
};

// Nom d'un tarif au m² (« Fenêtre coulissante », « Volet roulant »…), partagé par les réglages et le panneau des tarifs.
export const tariffLabel = (k: TariffKey, t: T) => {
  const [cat, kind] = k.split(".") as [Category, string];
  if (cat === "volet") return t(`shutter.${kind as "roulant" | "rideau"}`);
  if (cat === "garde-corps") return `${t("cat.garde-corps")} ${t(`guard.${kind as "barreaudage" | "verre"}`)}`;
  if (cat === "cloison") return t("cat.cloison");
  if (cat === "mur-rideau") return `${t("cat.mur-rideau")} ${kind === "soufflet" ? t("cw.vent") : t(`cw.${kind as "vec" | "capot"}`)}`;
  return `${t(`cat.${cat}`)} ${t(`opening.${kind as Opening}`)}`;
};

// Lignes de détail d'un ouvrage (gamme, couleur, vitrage, options), pour le PDF.
export function lineDetails(l: Line, t: T): string[] {
  const out = [[t(`range.${l.range}`), l.series, t(`finish.${l.finish}`)].filter(Boolean).join(" · ")];
  if (l.category === "volet") {
    out.push([t(`box.${l.box ?? "apparent"}`), t(`slat.${l.slat ?? (l.shutter === "roulant" ? "39" : "pleine")}`)].join(" · "));
    if (l.net) out.push(t("editor.vnet"));
    return out;
  }
  if (l.opening === "jalousie") out.push(`${nacoBlades(l.height)} ${t("naco.blades")}`);
  if (l.category === "porte") out.push(t(`infill.${l.infill}`));
  if (l.category === "mur-rideau") {
    const g = cwGrid(l);
    out.push(`${t(`cw.${g.system}`)} · ${g.cols.join(" + ")} × ${g.rows.join(" + ")} mm`);
    const vents = g.cells.flatMap((c, k) => (c.vent ? [cwRef(k, g.cols.length)] : []));
    if (vents.length) out.push(`${vents.length} ${t("editor.cwVentsWord")} : ${vents.join(", ")}`);
  }
  const hasGlass = l.category === "garde-corps" ? l.guard === "verre" : !(l.category === "porte" && l.infill === "pleine");
  if (hasGlass) out.push([t(`glass.${l.glassType}`), t(`thickness.${l.thickness}`), l.pattern !== "none" && t(`pattern.${l.pattern}`)].filter(Boolean).join(", "));
  if (l.extras.length) out.push(l.extras.map((e) => t(`extra.${e}`)).join(", "));
  return out;
}
