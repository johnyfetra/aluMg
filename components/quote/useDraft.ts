"use client";
import { useEffect, useRef, useState } from "react";
import { NEW_DRAFT, clearDraft, loadDraft, saveDraft, usableDraft } from "@/lib/offline";
import type { Quote } from "@/lib/model";

// Brouillon gardé dans le téléphone à chaque modification : rien n'est perdu si le réseau coupe avant l'enregistrement.
// Le brouillon d'un devis existant n'est repris que s'il part de la même version (sinon le client ou un autre appareil l'a changé entre-temps).
export function useDraft(existing: Quote | undefined, fresh: () => Quote) {
  // après le premier enregistrement d'un nouveau devis, son brouillon suit son identifiant (sinon il resservirait au prochain nouveau devis)
  const [key, setKey] = useState(existing?.id ?? NEW_DRAFT);
  const [initial] = useState(() => {
    const d = loadDraft(key);
    if (usableDraft(d, existing)) return { quote: d, restored: true };
    if (d) clearDraft(key);
    return { quote: existing ?? fresh(), restored: false };
  });
  const [q, setQ] = useState<Quote>(initial.quote);
  const clean = useRef<Quote | undefined>(existing);
  // un brouillon repris n'est pas encore enregistré sur le serveur
  const [base, setBase] = useState<Quote | undefined>(initial.restored ? undefined : initial.quote);
  useEffect(() => {
    if (q !== clean.current) saveDraft(key, q);
  }, [q, key]);
  // devis enregistré sur le serveur : le brouillon n'a plus lieu d'être
  const commit = (saved: Quote) => {
    clean.current = saved;
    clearDraft(key);
    clearDraft(saved.id);
    setKey(saved.id);
    setBase(saved);
    setQ(saved);
  };
  // quitter sans enregistrer : le brouillon gardé sur l'appareil part aussi
  const discard = () => clearDraft(key);
  return { q, setQ, commit, discard, dirty: q !== base, restored: initial.restored };
}
