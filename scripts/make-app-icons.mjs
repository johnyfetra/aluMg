// Icônes des applications (Android : appli/ et mobile/, iOS : appli/ios) tirées du même repère que app/icon.svg.
// Le dessin occupe la moitié de l'icône : il reste dans la zone sûre des masques ronds d'Android et des coins d'iOS.
// Usage : node scripts/make-app-icons.mjs
import { existsSync } from "node:fs";
import sharp from "sharp";

const glyph = (size, ratio, shape) => {
  const g = size * ratio, o = (size - g) / 2, k = g / 24;
  const bg = { square: `<rect width="${size}" height="${size}" rx="${size * 0.22}" fill="#1A74C7"/>`, round: `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#1A74C7"/>`, full: `<rect width="${size}" height="${size}" fill="#1A74C7"/>`, none: "" }[shape];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${bg}<g transform="translate(${o} ${o}) scale(${k}) translate(-4 -4)"><path d="M4 4h8v16h16v8H4z" fill="#EEF3F8"/><path d="M16 4h12v12H16z" fill="#FF9F43"/></g></svg>`);
};
const png = (svg, file, flatten = false) => (flatten ? sharp(svg).flatten({ background: "#1A74C7" }) : sharp(svg)).png().toFile(file);

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const app of ["appli", "mobile"]) {
  for (const [d, x] of Object.entries(densities)) {
    const dir = `${app}/android/app/src/main/res/mipmap-${d}`;
    await png(glyph(48 * x, 0.5, "square"), `${dir}/ic_launcher.png`);
    await png(glyph(48 * x, 0.5, "round"), `${dir}/ic_launcher_round.png`);
    // même proportion que le vecteur adaptatif : 45.6 dp sur 108
    if (existsSync(`${dir}/ic_launcher_foreground.png`)) await png(glyph(108 * x, 45.6 / 108, "none"), `${dir}/ic_launcher_foreground.png`);
  }
}
// iOS : une seule image 1024, opaque et carrée (le système arrondit les coins lui-même)
const ios = "appli/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png";
if (existsSync(ios)) await png(glyph(1024, 0.5, "full"), ios, true);
// icône de l'écran d'accueil iOS pour le site (Safari > Sur l'écran d'accueil)
await png(glyph(180, 0.56, "full"), "app/apple-icon.png", true);
console.log("icônes écrites");
// écran de lancement iOS : fond bleu, repère au centre (trois copies attendues par Splash.imageset)
for (const n of ["", "-1", "-2"]) {
  const f = `appli/ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${n}.png`;
  if (existsSync(f)) await png(glyph(2732, 0.12, "full"), f, true);
}
