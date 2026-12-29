"use client";
import Link from "next/link";
import { Avatar } from "@/components/ui";
import { useAcquaintances } from "@/lib/client";
import type { Author } from "@/lib/feed-model";
import type { T } from "@/lib/i18n";
import AcquaintButton from "./AcquaintButton";
import { roleLabel } from "./describe";

function Person({ a, t, action }: { a: Author; t: T; action?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <Avatar name={a.name} src={a.avatar} size={32} round={a.role !== "menuisier"} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{a.slug ? <Link href={`/menuisiers/${a.slug}`} className="hover:underline">{a.name}</Link> : a.name}</p>
        <p className="truncate text-xs text-muted">{roleLabel(a, t)}{a.city && ` · ${a.city}`}</p>
      </div>
      {action && <AcquaintButton userId={a.id} t={t} />}
    </li>
  );
}

export default function Acquaintances({ t }: { t: T }) {
  const { data } = useAcquaintances();
  if (!data) return null;
  return (
    <section className="card space-y-3" aria-labelledby="h-acq">
      {data.received.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold">{t("acq.received")}</h2>
          <ul className="space-y-2">{data.received.map((a) => <Person key={a.id} a={a} t={t} action />)}</ul>
        </div>
      )}
      <h2 id="h-acq" className="text-sm font-semibold">{t("acq.title")} <span className="font-normal text-muted">{data.known.length}</span></h2>
      {data.known.length ? <ul className="space-y-2">{data.known.map((a) => <Person key={a.id} a={a} t={t} />)}</ul> : <p className="text-xs text-muted">{t("acq.none")}</p>}
    </section>
  );
}
