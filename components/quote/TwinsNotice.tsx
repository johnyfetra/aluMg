"use client";
import type { T } from "@/lib/i18n";
import type { Line } from "@/lib/model";
import { mergeTwins, twinGroups } from "@/lib/twins";

// Ouvrage dupliqué resté identique : regrouper en un seul ouvrage avec la quantité, ou ouvrir la copie pour y régler ce qui change.
export default function TwinsNotice({ t, lines, onLines, onEdit }: { t: T; lines: Line[]; onLines: (lines: Line[]) => void; onEdit: (id: string) => void }) {
  return twinGroups(lines).map((g) => (
    <div key={lines[g[0]].id} role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 basis-56">{t("editor.twins").replace("{n}", g.map((i) => i + 1).join(", "))}</span>
      <button type="button" className="btn-secondary !min-h-9" onClick={() => onLines(mergeTwins(lines, g))}>{t("editor.twinsMerge").replace("{q}", String(g.reduce((a, i) => a + lines[i].qty, 0)))}</button>
      <button type="button" className="btn-secondary !min-h-9" onClick={() => onEdit(lines[g[g.length - 1]].id)}>{t("editor.twinsEdit").replace("{n}", String(g[g.length - 1] + 1))}</button>
    </div>
  ));
}
