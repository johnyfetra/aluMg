"use client";
import { FileText, Film, ImagePlus, ListChecks, Plus, Send, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { Avatar } from "@/components/ui";
import { readLines } from "@/lib/request-reader";
import { IMPORT_ENABLED } from "@/lib/features";
import { request, useMe } from "@/lib/client";
import { ADMIN_POST_MIME, AUDIENCES, type Audience, POST_FILES, POST_MIME, type PostItem } from "@/lib/feed-model";
import { useI18n } from "@/lib/i18n";
import { analyze } from "@/lib/intake";
import { compressImage } from "@/lib/image";
import { sizeLabel } from "@/lib/attach";
import { workType } from "@/lib/model";
import { itemChips } from "./describe";
import { feedError } from "./feedError";
import GuidedItem from "./GuidedItem";

type Pending = { key: string; name: string; mime: string; size: number; data: string; preview: string };
const b64 = (dataUrl: string) => dataUrl.split(",")[1] ?? "";
const readAsDataUrl = (file: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(file); });

type Send = (body: { body: string; items: PostItem[]; city: string; files: { name: string; mime: string; data: string }[]; audience?: Audience }) => Promise<unknown>;

// Demande de devis d'un client ; pour l'administration (admin) : publication libre (actualité, tuto, lien, vidéo) avec le public choisi.
export default function Composer({ onPosted, admin = false }: { onPosted: () => void; admin?: boolean }) {
  const { data: me } = useMe();
  return <ComposerForm onPosted={onPosted} admin={admin} author={me} send={(b) => request("POST", "/api/feed", b)} />;
}

// Formulaire seul : le site l'envoie avec la session, l'application AluMg Devis avec son jeton (send) ; erreurs attendues en ApiError.
export function ComposerForm({ onPosted, admin = false, author, send }: { onPosted: () => void; admin?: boolean; author?: { name: string; avatar?: string }; send: Send }) {
  const { t } = useI18n();
  const toast = useToast();
  const me = author;
  const [body, setBody] = useState("");
  const [items, setItems] = useState<PostItem[]>([]);
  const [city, setCity] = useState("");
  const [files, setFiles] = useState<Pending[]>([]);
  const [audience, setAudience] = useState<Audience>("all");
  const mimes = admin ? ADMIN_POST_MIME : POST_MIME;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const understood = useMemo(() => (items.length || body.trim().length < 8 ? [] : analyze(body).items.map((i) => itemChips({ work: workType({ category: i.spec.category, opening: i.spec.opening ?? "coulissant", shutter: i.spec.shutter ?? "roulant" }), opening: i.spec.opening, width: i.spec.width, height: i.spec.height, qty: i.spec.qty, finish: i.spec.finish }, t))), [items.length, body, t]);
  const filled = body.trim().length > 0 || files.length > 0 || items.some((i) => Object.keys(i).length > 0);

  const add = async (list: FileList | null) => {
    setError("");
    for (const f of Array.from(list ?? []).slice(0, POST_FILES.maxFiles - files.length)) {
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      const mime = Object.keys(mimes).find((m) => mimes[m].includes(ext)) ?? "";
      if (!mime) { setError(t(admin ? "feed.err.bad_file_admin" : "feed.err.bad_file")); continue; }
      const video = mime.startsWith("video/");
      const raw = !mime.startsWith("image/"); // photo réduite ; document et vidéo envoyés tels quels
      const url = raw ? await readAsDataUrl(f) : await compressImage(f);
      const data = b64(url);
      const size = Math.floor((data.length * 3) / 4);
      if (size > POST_FILES.maxFile) { setError(t(video ? "feed.err.bad_file_admin" : "feed.err.too_big")); continue; }
      const name = raw ? f.name : f.name.replace(/\.[^.]+$/, "") + ".jpg";
      setFiles((cur) => [...cur, { key: crypto.randomUUID(), name, mime: raw ? mime : "image/jpeg", size, data, preview: raw ? "" : url }]);
      if (raw && !video && !admin && IMPORT_ENABLED) await readMeasures(f);
    }
    if (pick.current) pick.current.value = "";
  };

  // document de mesures : ses ouvrages (type, cotes, quantité) remplissent les champs guidés, que le client relit avant de publier ;
  // le fichier reste joint, le menuisier le voit tel quel. Lecture dans le navigateur (components/quote/importFile.ts).
  const readMeasures = async (f: File) => {
    setReading(true);
    try {
      const { fileText } = await import("@/components/quote/importFile");
      const found = readLines(await fileText(f));
      if (!found.length) return setNotice(t("feed.readNone"));
      setItems((cur) => [...cur.filter((i) => Object.keys(i).length > 0), ...found].slice(0, 20));
      setNotice(t("feed.readFound").replace("{n}", String(found.length)));
    } catch {
      setNotice(t("feed.readNone"));
    } finally {
      setReading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filled) return setError(t("feed.empty"));
    setBusy(true);
    setError("");
    try {
      await send({ body, items, city, files: files.map(({ name, mime, data }) => ({ name, mime, data })), ...(admin ? { audience } : {}) });
      setBody(""); setItems([]); setFiles([]); setNotice("");
      toast.success(t(admin ? "feed.adminPublished" : "feed.published"), t(admin ? "feed.adminPublishedText" : "feed.publishedText"));
      onPosted();
    } catch (err) {
      setError(feedError(err, t, admin));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4" aria-labelledby="h-compose">
      <div className="flex items-start gap-3">
        <Avatar name={me?.name ?? ""} src={me?.avatar} size={44} round />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 id="h-compose" className="text-base font-semibold">{t(admin ? "feed.adminTitle" : "feed.composeTitle")}</h2>
          <textarea aria-labelledby="h-compose" className="input min-h-28 resize-y" maxLength={3000} placeholder={t(admin ? "feed.adminPlaceholder" : "feed.placeholder")} value={body} onChange={(e) => setBody(e.target.value)} />
          {understood.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs" aria-live="polite">
              <span className="text-muted">{t("feed.understood")}</span>
              {understood.map((chips, i) => <span key={i} className="rounded-full bg-primary/10 px-2.5 py-1 font-medium text-primary">{chips.join(" · ")}</span>)}
            </div>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-muted">{t("feed.guideHint")}</p>
          {items.map((it, i) => (
            <GuidedItem key={i} n={i + 1} item={it} t={t} onChange={(next) => setItems((cur) => cur.map((x, j) => (j === i ? next : x)))} onRemove={() => setItems((cur) => cur.filter((_, j) => j !== i))} />
          ))}
        </div>
      )}

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f) => (
            <li key={f.key} className="relative">
              {f.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.preview} alt={f.name} className="size-20 rounded-lg border border-line object-cover" />
              ) : (
                <span className="flex h-20 w-36 flex-col justify-center gap-1 rounded-lg border border-line bg-surface-2 px-2 text-xs">{f.mime.startsWith("video/") ? <Film size={18} aria-hidden className="text-primary" /> : <FileText size={18} aria-hidden className="text-danger" />}<span className="truncate font-medium">{f.name}</span><span className="text-muted">{sizeLabel(f.size)}</span></span>
              )}
              <button type="button" onClick={() => setFiles((cur) => cur.filter((x) => x.key !== f.key))} aria-label={`${t("common.delete")} ${f.name}`} className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full border border-line bg-surface shadow"><X size={14} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}

      {/* administration : mêmes champs qu'une demande (ouvrages, ville), plus le public visé */}
      {admin && (
        <fieldset className="min-w-0 space-y-1.5">
          <legend className="text-sm font-semibold">{t("feed.audience")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {AUDIENCES.map((a) => (
              <button key={a} type="button" aria-pressed={audience === a} onClick={() => setAudience(a)} className="min-h-9 rounded-full border border-line px-3 text-sm font-medium aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">{t(`feed.audience.${a}`)}</button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label className="block min-w-0 space-y-1">
          <span className="text-sm font-semibold">{t("feed.city")}</span>
          <input className="input" maxLength={80} placeholder={t("feed.cityPh")} value={city} onChange={(e) => setCity(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => setItems((cur) => [...cur, {}])}>
            {items.length ? <Plus size={16} aria-hidden /> : <ListChecks size={16} aria-hidden />}
            {items.length ? t("feed.addWork") : t("feed.guide")}
          </button>
          <button type="button" className="btn-secondary" disabled={files.length >= POST_FILES.maxFiles} onClick={() => pick.current?.click()}><ImagePlus size={16} aria-hidden />{t(admin ? "feed.attachAdmin" : "feed.attach")}</button>
          <input ref={pick} type="file" hidden multiple accept={Object.keys(mimes).join(",")} onChange={(e) => void add(e.target.files)} />
        </div>
      </div>

      {(reading || notice) && <p role="status" className="text-sm text-muted">{reading ? t("feed.reading") : notice}</p>}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      <div className="flex justify-end">
        <button type="submit" className="btn-primary" disabled={busy || reading}><Send size={16} aria-hidden />{t(admin ? "feed.adminTitle" : "feed.publish")}</button>
      </div>
    </form>
  );
}
