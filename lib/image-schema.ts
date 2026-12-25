import { z } from "zod";
import { matchesMime } from "./sniff";

// Image reçue en data URL : formats raster uniquement (jamais de SVG, qui peut embarquer des scripts), taille bornée.
export const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
// Le contenu doit être une vraie image du type annoncé (signature des premiers octets), pas seulement en avoir l'en-tête.
export const isDataImage = (v: string) => {
  const m = DATA_IMAGE.exec(v);
  return !!m && matchesMime(`image/${m[1]}`, v.slice(v.indexOf(",") + 1));
};
export const dataImage = (maxLen: number) => z.string().max(maxLen).refine((v) => v === "" || isDataImage(v), "image");
