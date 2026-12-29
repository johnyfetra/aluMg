import { cap } from "@/components/quote/line";
import { workLabel } from "@/components/quote/WorkPicker";
import type { Author, PostItem } from "@/lib/feed-model";
import { DATE_LOCALE, type Locale, type T } from "@/lib/i18n";
import { FINISHES, GLASSES } from "@/lib/model";

// Ce que le client a donné d'un ouvrage, en étiquettes courtes (« Fenêtre », « Coulissante », « 150 × 100 cm », « × 2 », « Blanc »).
// Un détail absent (« je ne sais pas ») n'apparaît pas.
export function itemChips(i: PostItem, t: T): string[] {
  const cm = (mm: number) => Math.round(mm / 10);
  const approx = i.measure === "approx" ? "≈ " : "";
  const size = i.measure === "onsite" ? t("feed.measure.onsiteChip") : i.width && i.height ? `${approx}${cm(i.width)} × ${cm(i.height)} cm` : i.width ? `${t("feed.width")} ${approx}${cm(i.width)} cm` : i.height ? `${t("feed.height")} ${approx}${cm(i.height)} cm` : "";
  const finish = FINISHES.find((f) => f.id === i.finish);
  const glass = GLASSES.find((g) => g.id === i.glassType);
  return [
    i.work ? workLabel(i.work, t) : "",
    i.opening && i.work !== "naco" ? cap(t(`opening.${i.opening}`)) : "",
    size,
    i.qty && i.qty > 1 ? `× ${i.qty}` : "",
    finish ? t(finish.label) : "",
    glass ? t(glass.label) : "",
    i.range ? t(`range.${i.range}`) : "",
    i.note ?? "",
  ].filter(Boolean);
}

export const roleLabel = (a: Author, t: T) => t(a.role === "menuisier" ? "feed.roleJoiner" : a.role === "admin" ? "feed.roleTeam" : "feed.roleClient");

export function ago(iso: string, locale: Locale, now = Date.now()) {
  const s = Math.round((new Date(iso).getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(DATE_LOCALE[locale], { numeric: "auto" });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [["second", 60], ["minute", 60], ["hour", 24], ["day", 7], ["week", 4.35], ["month", 12], ["year", Infinity]];
  let v = s;
  for (const [unit, size] of steps) {
    if (Math.abs(v) < size) return rtf.format(Math.round(v), unit);
    v /= size;
  }
  return rtf.format(Math.round(v), "year");
}
