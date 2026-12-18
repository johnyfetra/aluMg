"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { FieldError, RequiredMark } from "../ui";
import { useI18n } from "@/lib/i18n";
import type { Messages } from "@/lib/messages/fr";

// Force indicative d'un mot de passe (0 à 4) : longueur et variété des caractères. Le serveur reste seul juge (voir lib/password.ts).
export const passwordScore = (p: string) => {
  const points = [p.length >= 8, p.length >= 12, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
  return p ? Math.min(4, Math.max(1, points - (p.length < 8 ? 1 : 0))) : 0;
};
const LABELS = ["", "auth.pw.weak", "auth.pw.fair", "auth.pw.good", "auth.pw.strong"] as const;
const COLORS = ["", "bg-danger", "bg-warn", "bg-ok", "bg-ok"] as const;

// noPaste : ni coller, ni glisser, ni copier ou couper (confirmation à l'inscription : le mot de passe est tapé deux fois, une faute de frappe se voit).
// onValue : la valeur à chaque frappe (comparaison avec la confirmation) ; note : message sous le champ quand il n'y a pas d'erreur.
export default function PasswordField({ id, name, label, signup, error, onInput, onValue, required = true, autoComplete, noPaste = false, note }: { id: string; name: string; label: string; signup: boolean; error?: string; onInput?: () => void; onValue?: (v: string) => void; required?: boolean; autoComplete?: string; noPaste?: boolean; note?: React.ReactNode }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState("");
  const block = noPaste ? (e: React.SyntheticEvent) => e.preventDefault() : undefined;
  const score = signup ? passwordScore(value) : 0;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-[13px] font-medium text-ink/90">{label}{required && <RequiredMark />}</label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          required={required}
          maxLength={200}
          autoComplete={autoComplete ?? (signup ? "new-password" : "current-password")}
          className="input !pr-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          value={value}
          onChange={(e) => { setValue(e.target.value); onValue?.(e.target.value); onInput?.(); }}
          onPaste={block}
          onDrop={block}
          onCopy={block}
          onCut={block}
        />
        <button type="button" onClick={() => setShown((s) => !s)} aria-label={t(shown ? "auth.hidePassword" : "auth.showPassword")} aria-pressed={shown} className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink">
          {shown ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : note}
      {signup && (
        <div aria-live="polite" className="space-y-1">
          <div className="flex gap-1" aria-hidden>
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={`h-1 flex-1 rounded-full ${n <= score ? COLORS[score] : "bg-surface-2"}`} />
            ))}
          </div>
          <p className="flex justify-between text-xs text-muted">
            <span>{error ? "" : t("auth.pw.tip")}</span>
            {score > 0 && <span className="font-medium text-ink/80">{t(LABELS[score] as keyof Messages)}</span>}
          </p>
        </div>
      )}
    </div>
  );
}
