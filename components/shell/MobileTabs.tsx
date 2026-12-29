"use client";
import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import type { Item, Nav } from "./nav";

// Onglets du téléphone tirés de nav.ts : action principale au centre, messagerie en haut, le reste dans « Menu ».
function mobileTabs(nav: Nav): Item[] {
  const items = (nav.groups[0]?.items ?? []).filter((i) => i.href !== "/messages").slice(0, 4);
  return nav.cta ? [...items.slice(0, 2), nav.cta, ...items.slice(2)] : items;
}

export default function MobileTabs({ nav, onMenu, menuOpen, menuRef }: { nav: Nav; onMenu: () => void; menuOpen: boolean; menuRef: RefObject<HTMLButtonElement | null> }) {
  const { t } = useI18n();
  const path = usePathname();
  const tabs = mobileTabs(nav);
  const tab = "relative flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium leading-tight";
  const bar = "absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-primary";
  return (
    <nav aria-label={t("nav.group.main")} className="mt-2 flex liquid rounded-2xl px-1 lg:hidden">
      {tabs.map((i) => {
        const on = i.match(path);
        return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`${tab} ${on ? "text-primary" : "text-muted hover:text-ink"}`}>
            <i.Icon size={22} strokeWidth={on ? 2.4 : 2} aria-hidden />
            <span className="w-full truncate text-center">{t(i.short ?? i.key)}</span>
            {on && <span aria-hidden className={bar} />}
          </Link>
        );
      })}
      <button ref={menuRef} data-tour="menu" type="button" onClick={onMenu} aria-expanded={menuOpen} aria-controls="app-navigation" className={`${tab} ${menuOpen ? "text-primary" : "text-muted hover:text-ink"}`}>
        <Menu size={22} aria-hidden />
        <span>{t("nav.menu")}</span>
      </button>
    </nav>
  );
}
