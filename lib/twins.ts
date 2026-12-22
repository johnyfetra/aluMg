import type { Line } from "./model";

// Clés triées : deux objets égaux donnent le même JSON, quel que soit l'ordre où leurs champs ont été posés.
export const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)])) : v);

// Ouvrages identiques à la quantité près (le menuisier a dupliqué au lieu d'augmenter la quantité) : index regroupés, dans l'ordre du devis.
export function twinGroups(lines: Line[]): number[][] {
  const groups = new Map<string, number[]>();
  lines.forEach((l, i) => {
    const k = JSON.stringify(canon({ ...l, id: "", qty: 0 }));
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  return [...groups.values()].filter((g) => g.length > 1);
}

// Garde le premier ouvrage du groupe avec la somme des quantités et retire les autres.
export function mergeTwins(lines: Line[], group: number[]): Line[] {
  const [first, ...rest] = group;
  const qty = Math.min(999, group.reduce((a, i) => a + lines[i].qty, 0));
  return lines.flatMap((l, i) => (i === first ? [{ ...l, qty }] : rest.includes(i) ? [] : [l]));
}
