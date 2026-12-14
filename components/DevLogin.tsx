"use client";
import { HardHat, ShieldCheck, UserRound } from "lucide-react";
import { useState } from "react";
import { homeFor } from "@/lib/client";

// Développement seulement (monté par app/layout.tsx hors production) : connexion en un clic aux comptes de démonstration, sur toutes les pages.
// Les routes /api/auth/demo-* répondent 404 en production et sur une base distante.
const ROLES = [["admin", "Admin", ShieldCheck], ["menuisier", "Menuisier", HardHat], ["client", "Client", UserRound]] as const;

export default function DevLogin() {
  const [error, setError] = useState("");
  const enter = async (role: (typeof ROLES)[number][0]) => {
    setError("");
    const r = await fetch(`/api/auth/demo-${role}`, { method: "POST" }).catch(() => null);
    if (r?.ok) location.assign(homeFor(role));
    else setError(r ? `${r.status}` : "réseau");
  };
  return (
    <details className="fixed bottom-3 left-3 z-[60] print:hidden">
      <summary className="cursor-pointer list-none rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-bg shadow-lg [&::-webkit-details-marker]:hidden">DEV</summary>
      <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-2 shadow-xl">
        {ROLES.map(([role, label, Icon]) => (
          <button key={role} type="button" onClick={() => enter(role)} className="btn-secondary !min-h-9 justify-start !px-3 text-sm">
            <Icon size={15} aria-hidden />
            {label}
          </button>
        ))}
        {error && <p role="alert" className="px-1 text-xs text-danger">Échec ({error})</p>}
      </div>
    </details>
  );
}
