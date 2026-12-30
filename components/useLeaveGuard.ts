"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useConfirm } from "./ConfirmDialog";
import { useI18n } from "@/lib/i18n";

// Modifications non enregistrées (devis, réglages) : alerte du navigateur à la fermeture ou au rechargement, et `onLeave` sur un lien interne de l'app.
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

// Page de réglages : quitter avec des modifications propose d'enregistrer (save rend true si c'est fait) ou d'abandonner.
// draft : une partie modifiée qui ne s'enregistre pas avec la page (une série ouverte) : rester pour la terminer, ou partir sans elle.
export function useSaveGuard(dirty: boolean, save: () => Promise<boolean>, draft = false) {
  const { t } = useI18n();
  const ask = useConfirm();
  const router = useRouter();
  useLeaveGuard(dirty || draft, async (href) => {
    if (draft) {
      if ((await ask({ title: t("editor.leaveTitle"), message: t("settings.leaveDraft"), confirmLabel: t("editor.leaveDiscard"), tone: "danger" })) !== true) return;
    } else {
      const answer = await ask({ title: t("editor.leaveTitle"), message: t("settings.leaveText"), confirmLabel: t("editor.leaveSave"), altLabel: t("editor.leaveDiscard") });
      if (!answer || (answer === true && !(await save()))) return;
    }
    router.push(href);
  });
}
