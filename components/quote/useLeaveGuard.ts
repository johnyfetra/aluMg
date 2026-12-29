"use client";
import { useEffect, useRef } from "react";

// Devis non enregistré : alerte du navigateur à la fermeture ou au rechargement, et `onLeave` sur un lien interne de l'app.
// shortcut: le bouton « retour » du navigateur n'est pas intercepté (l'App Router n'a pas d'événement de navigation).
export function useLeaveGuard(dirty: boolean, onLeave: (href: string) => void) {
  const leave = useRef(onLeave);
  useEffect(() => { leave.current = onLeave; });
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      e.preventDefault();
      e.stopPropagation(); // avant le onClick de <Link>
      leave.current(url.pathname + url.search + url.hash);
    };
    addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty]);
}
