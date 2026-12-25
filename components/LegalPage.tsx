import type { ReactNode } from "react";

// Mise en page des pages légales : titre, date de mise à jour, sections lisibles.
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article lang="fr" className="public-container max-w-3xl py-12 sm:py-16 [&_a]:text-primary [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:leading-7 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:leading-7">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <p className="text-sm text-muted">Mise à jour : {updated}</p>
      {children}
    </article>
  );
}
