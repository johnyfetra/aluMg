import { FileSearch } from "lucide-react";

// Filtre rapide : seulement les demandes de devis des clients.
export default function RequestsChip({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold text-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">
      <FileSearch size={16} aria-hidden />
      {label}
    </button>
  );
}
