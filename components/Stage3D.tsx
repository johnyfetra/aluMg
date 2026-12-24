"use client";
import { RoundedBox, useTexture } from "@react-three/drei";
import { Component, type ReactNode, Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";

// Décor photo facultatif : chargé en arrière-plan ; une image introuvable (hors ligne, fichier absent) le retire au lieu de faire tomber la page.
export class Optional extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : <Suspense fallback={this.props.fallback ?? null}>{this.props.children}</Suspense>;
  }
}

// Décor de la vue 3D : façade en crépi, terrasse en travertin qui descend en gradins vers un jardin de bord de mer (photo en fond),
// et pièce intérieure (salon en photo, cuisine, douche) pour regarder l'ouvrage depuis dedans. Textures canvas générées en local ; photos dans public/3d.

export type Stage = { wall: string; ground: string; sky: string; interior?: string; sill?: number };

// Bruit fractal qui se raccorde sur ses bords (réseau périodique) : base des enduits, sans couture quand la texture se répète.
function fbm(N: number, from: number, octaves: number, seed: number, gain = 0.5) {
  const out = new Float32Array(N * N);
  const r = rnd(seed);
  let amp = 1;
  let sum = 0;
  for (let o = 0, cells = from; o < octaves; o++, cells *= 2, amp *= gain) {
    const grid = Float32Array.from({ length: cells * cells }, r);
    const k = cells / N;
    for (let y = 0; y < N; y++) {
      const fy = y * k, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < N; x++) {
        const fx = x * k, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const c0 = x0 % cells, c1 = (x0 + 1) % cells;
        const top = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * sx;
        const bot = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * sx;
        out[y * N + x] += (top + (bot - top) * sy) * amp;
      }
    }
    sum += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

// Enduit lissé et peint : une texture de détail presque blanche (teintée par la couleur du mur dans le matériau : la couleur choisie reste fidèle,
// et en changer ne régénère rien), un relief très léger en carte de normales (passes de taloche, rares grains) qui ne se voit qu'en lumière rasante,
// et de grandes variations douces sur un second jeu d'UV beaucoup plus large, pour que la répétition du carreau ne se voie pas sur la façade.
const PLASTER_TILE = 1.5; // mètres couverts par un carreau de texture (1024 px : environ 1,5 mm par pixel, net de près ; 512 px sur les profils plus légers)
// Générée une fois par taille et gardée : environ 140 ms en 1024 px sur un ordinateur récent, 4 fois moins en 512 (profils éco et équilibré, téléphones).
const plasters = new Map<number, { map: THREE.Texture; normal: THREE.Texture; stains: THREE.Texture }>();
function makePlaster(N: number) {
  const hit = plasters.get(N);
  if (hit) return hit;
  const k = N / 1024; // le dessin garde la même taille réelle de grain quelle que soit la résolution
  const fine = fbm(N, 64, k < 1 ? 3 : 4, 3, 0.6); // granulat (une octave de moins en 512 : elle tomberait sous le pixel)
  const mid = fbm(N, 8, 4, 9); // ondulations de la taloche, reprises
  const h = new Float32Array(N * N);
  const r = rnd(20251);
  for (let i = 0; i < h.length; i++) h[i] = fine[i] * 0.75 + mid[i] * 0.25;
  // quelques grains et pores isolés : la peinture lisse ne cache pas tout l'enduit
  for (let i = 0; i < 1500; i++) {
    const cx = Math.floor(r() * N), cy = Math.floor(r() * N), rad = Math.max(1, Math.round((1 + Math.floor(r() * 2)) * k)), up = r() > 0.4 ? 0.15 : -0.2;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const f = 1 - Math.hypot(dx, dy) / (rad + 0.5);
      if (f > 0) h[((cy + dy + N) % N) * N + ((cx + dx + N) % N)] += up * f;
    }
  }
  const can = (draw: (d: Uint8ClampedArray) => void, size = N) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const x = c.getContext("2d")!;
    const img = x.createImageData(size, size);
    draw(img.data);
    x.putImageData(img, 0, 0);
    return c;
  };
  const patches = fbm(N, 2, 3, 41);
  const paint = can((d) => {
    for (let i = 0; i < h.length; i++) {
      const v = 255 * Math.min(1, 0.97 + (patches[i] - 0.5) * 0.05 + (h[i] - 0.5) * 0.04); // proche du blanc : la couleur choisie n'est presque pas assombrie
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      d[i * 4 + 3] = 255;
    }
  });
  const normal = can((d) => {
    const s = 1.4 * k; // relief léger d'enduit lissé, à pente égale quelle que soit la résolution
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const nx = -(h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)]) * s;
      const ny = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * s; // la toile a l'axe y vers le bas, la texture vers le haut
      const l = Math.hypot(nx, ny, 1);
      d[i * 4] = (nx / l) * 127.5 + 127.5;
      d[i * 4 + 1] = (ny / l) * 127.5 + 127.5;
      d[i * 4 + 2] = (1 / l) * 127.5 + 127.5;
      d[i * 4 + 3] = 255;
    }
  });
  const S = 256;
  const big = fbm(S, 3, 4, 77);
  const stains = can((d) => {
    for (let i = 0; i < big.length; i++) {
      const v = 255 * Math.min(1, 0.86 + big[i] * 0.2); // variations douces de lumière ambiante, pas de taches
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      d[i * 4 + 3] = 255;
    }
  }, S);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const st = tex(stains, false);
  st.channel = 1; // lu sur le second jeu d'UV (grande échelle)
  const out = { map: tex(paint, true), normal: tex(normal, false), stains: st };
  plasters.set(N, out);
  return out;
}

// Pan de mur aux UV « monde » (en mètres) : le grain garde la même taille sur chaque face, tableaux de la baie compris, et se raccorde d'un pan à l'autre.
function WallBox({ s, p, color, rough = 0.88, texture }: { s: [number, number, number]; p: [number, number, number]; color: string; rough?: number; texture: number }) {
  const [w, h, d] = s;
  const [x, y, z] = p;
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(w, h, d);
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const uv = new Float32Array(pos.count * 2);
    const uv1 = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const X = pos.getX(i) + x, Y = pos.getY(i) + y, Z = pos.getZ(i) + z;
      const [a, b] = Math.abs(nor.getX(i)) > 0.5 ? [Z, Y] : Math.abs(nor.getY(i)) > 0.5 ? [X, Z] : [X, Y];
      uv[i * 2] = a / PLASTER_TILE;
      uv[i * 2 + 1] = b / PLASTER_TILE;
      uv1[i * 2] = a / 11;
      uv1[i * 2 + 1] = b / 11;
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("uv1", new THREE.BufferAttribute(uv1, 2));
    return g;
  }, [w, h, d, x, y, z]);
  useEffect(() => () => geo.dispose(), [geo]);
  const t = typeof document === "undefined" ? null : makePlaster(texture);
  return (
    <mesh geometry={geo} position={p} castShadow receiveShadow>
      <meshStandardMaterial color={color} map={t?.map} normalMap={t?.normal} normalScale={[0.5, 0.5]} aoMap={t?.stains} aoMapIntensity={1} roughness={rough} />
    </mesh>
  );
}

// Textures procédurales (aucun fichier) : herbe, parquet, carrelage.
function canvasTex(draw: (x: CanvasRenderingContext2D) => void, rx: number, ry: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const rnd = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
// Parquet de chêne clair : lames de 19 cm décalées, teinte qui varie d'une lame à l'autre, fil du bois et joints fins.
const woodTex = () =>
  canvasTex((x) => {
    const r = rnd(11);
    for (let i = 0; i < 8; i++) {
      let at = -r() * 200;
      while (at < 256) {
        const len = 120 + r() * 140;
        const g = r();
        x.fillStyle = `rgb(${196 + g * 22},${160 + g * 20},${118 + g * 18})`;
        x.fillRect(at, i * 32, len, 32);
        for (let k = 0; k < 7; k++) {
          x.fillStyle = `rgba(110,75,40,${0.05 + r() * 0.08})`;
          x.fillRect(at, i * 32 + r() * 32, len, 0.6 + r());
        }
        x.fillStyle = "rgba(70,45,20,.45)";
        x.fillRect(at, i * 32, 1, 32);
        at += len;
      }
      x.fillStyle = "rgba(70,45,20,.4)";
      x.fillRect(0, i * 32, 256, 1);
    }
  }, 4, 3);
const tileTex = (base: string, grout: string, n = 4) =>
  canvasTex((x) => {
    x.fillStyle = base;
    x.fillRect(0, 0, 256, 256);
    x.fillStyle = grout;
    const s = 256 / n;
    for (let i = 0; i < n; i++) {
      x.fillRect(i * s, 0, 2, 256);
      x.fillRect(0, i * s, 256, 2);
    }
  }, 5, 4);
// Mobilier : parallélépipèdes et cylindres simples mais proportionnés, pour donner l'échelle d'une vraie pièce.
function Box({ s, p, c, r = 0.7, m = 0, round = 0, e, opacity }: { s: [number, number, number]; p: [number, number, number]; c: string; r?: number; m?: number; round?: number; e?: string; opacity?: number }) {
  const mat = <meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e ?? "#000"} emissiveIntensity={e ? 1.2 : 0} transparent={opacity !== undefined} opacity={opacity ?? 1} />;
  return round ? (
    <RoundedBox args={s} radius={round} smoothness={3} position={p} castShadow receiveShadow>{mat}</RoundedBox>
  ) : (
    <mesh position={p} castShadow receiveShadow>
      <boxGeometry args={s} />
      {mat}
    </mesh>
  );
}
function Cyl({ r, h, p, c, rb, rough = 0.6, m = 0, e }: { r: number; h: number; p: [number, number, number]; c: string; rb?: number; rough?: number; m?: number; e?: string }) {
  return (
    <mesh position={p} castShadow receiveShadow>
      <cylinderGeometry args={[r, rb ?? r, h, 24]} />
      <meshStandardMaterial color={c} roughness={rough} metalness={m} emissive={e ?? "#000"} emissiveIntensity={e ? 1.4 : 0} />
    </mesh>
  );
}
function Ball({ r, p, c, e }: { r: number; p: [number, number, number]; c: string; e?: string }) {
  return (
    <mesh position={p} castShadow>
      <sphereGeometry args={[r, 20, 14]} />
      <meshStandardMaterial color={c} roughness={0.9} emissive={e ?? "#000"} emissiveIntensity={e ? 1.5 : 0} />
    </mesh>
  );
}

// Photo posée sur un plan : fond de bord de mer (non éclairée, couleurs de la photo) ou mur du salon (éclairé comme la pièce).
function Photo({ url, size, position, lit = false }: { url: string; size: [number, number]; position: [number, number, number]; lit?: boolean }) {
  const map = useTexture(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  return (
    <mesh position={position} rotation={[0, lit ? 0 : Math.PI, 0]}>
      <planeGeometry args={size} />
      {lit ? <meshStandardMaterial map={map} roughness={0.9} /> : <meshBasicMaterial map={map} toneMapped={false} fog={false} />}
    </mesh>
  );
}
// Travertin clair des terrasses : fond crème, veines horizontales, petits trous, joints entre dalles de 60 × 120 cm.
const travertineTex = () =>
  canvasTex((x) => {
    const r = rnd(31);
    x.fillStyle = "#ddd0b9";
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      x.fillStyle = `rgba(${150 + r() * 60},${130 + r() * 50},${100 + r() * 40},${0.08 + r() * 0.12})`;
      x.fillRect(0, r() * 256, 256, 1 + r() * 3);
    }
    for (let i = 0; i < 500; i++) {
      x.fillStyle = "rgba(120,100,75,.35)";
      x.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1);
    }
    x.fillStyle = "rgba(120,105,85,.55)";
    for (let i = 0; i < 2; i++) x.fillRect(0, i * 128, 256, 1);
    for (let i = 0; i < 4; i++) x.fillRect(i * 64 + (i % 2) * 0, 0, 1, 256);
  }, 1, 1);
const grassTex = () =>
  canvasTex((x) => {
    const r = rnd(7);
    x.fillStyle = "#5c8d3f";
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 12000; i++) {
      x.fillStyle = ["#4c7d34", "#69a04a", "#578a3d", "#74a852"][Math.floor(r() * 4)];
      x.fillRect(r() * 256, r() * 256, 1, 2 + r() * 3);
    }
  }, 24, 8);

// Rideau de lin tombant en plis souples (plan ondulé), légèrement translucide.
function Curtain({ x, w, h, z }: { x: number; w: number; h: number; z: number }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h, 48, 1);
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * Math.PI * 9) * 0.035);
    g.computeVertexNormals();
    return g;
  }, [w, h]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[x, h / 2, z]} castShadow receiveShadow>
      <meshStandardMaterial color="#efe9df" roughness={1} side={THREE.DoubleSide} transparent opacity={0.94} />
    </mesh>
  );
}
// Plante d'intérieur : pot, feuilles allongées en gerbe (positions fixes d'un rendu à l'autre).
function Plant({ p, s = 1 }: { p: [number, number, number]; s?: number }) {
  const leaves = useMemo(() => {
    const r = rnd(3);
    return Array.from({ length: 22 }, () => ({ a: r() * Math.PI * 2, tilt: 0.25 + r() * 0.75, len: 0.35 + r() * 0.35, c: ["#2f5d34", "#3b6e3e", "#4a7d45"][Math.floor(r() * 3)] }));
  }, []);
  return (
    <group position={p} scale={s}>
      <Cyl r={0.2} rb={0.16} h={0.42} p={[0, 0.21, 0]} c="#e8e3da" rough={0.5} />
      <Cyl r={0.185} h={0.02} p={[0, 0.41, 0]} c="#3b2d22" rough={1} />
      {leaves.map((l, i) => (
        <group key={i} position={[0, 0.42, 0]} rotation={[0, l.a, l.tilt]}>
          <mesh position={[0, l.len / 2, 0]} scale={[0.07, l.len / 2, 0.012]} castShadow>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color={l.c} roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export type Room = "living" | "kitchen" | "shower";
// pièce de base, agrandie pour les grands ouvrages (voir Interior) : on y recule assez pour voir l'ouvrage entier
const RW0 = 6.4;
const RD0 = 4.6;
const RH0 = 2.75;
// profondeur de pièce pour un recul de caméra donné (mètres) : le recul tient dans la pièce avec une marge
export const roomDepth = (dist: number) => Math.max(RD0, dist + 1.2);
// Boîte de la pièce (largeur, hauteur, face du mur du fond) : la caméra du mode intérieur y reste, sinon elle passe derrière un mur
// (vu de dos, il disparaît) et montre le dessous du plancher.
export const roomBox = (W: number, H: number, sill: number, depth: number) => ({ halfW: Math.max(RW0, W + 3) / 2, h: Math.max(RH0, sill + H + 0.45), back: Z0 - depth });
const Z0 = -0.3; // face intérieure du mur de façade
const TERRACE = 3.2; // profondeur de la terrasse devant la façade
const STEP = 0.16; // hauteur d'une marche
const TREAD = 0.42; // giron d'une marche
const BEACH = 18; // distance du fond de bord de mer

// Pièce derrière la vitre : sol, murs, plafond, lumière chaude et mobilier élégant.
function Interior({ kind, W, H, sill, depth }: { kind: Room; W: number; H: number; sill: number; depth: number }) {
  const box = roomBox(W, H, sill, depth);
  const RW = box.halfW * 2;
  const RD = depth;
  const RH = box.h;
  const floorTex = useMemo(() => (typeof document === "undefined" ? null : kind === "living" ? woodTex() : kind === "kitchen" ? tileTex("#d9d2c4", "#bdb5a4", 4) : tileTex("#d7dadc", "#b7bcc0", 4)), [kind]);
  const wallTex = useMemo(() => (typeof document === "undefined" || kind !== "shower" ? null : tileTex("#e4e7e8", "#c3c8cb", 4)), [kind]);
  const wall = kind === "shower" ? "#ffffff" : kind === "kitchen" ? "#eee9df" : "#efe7da";
  const wallMat = <meshStandardMaterial map={wallTex ?? undefined} color={wall} roughness={kind === "shower" ? 0.35 : 1} />;
  const zc = Z0 - RD / 2;
  const zb = Z0 - RD;
  const light = kind === "living" ? "#ffddb0" : kind === "kitchen" ? "#fff0d4" : "#f4efe8";
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, zc]} receiveShadow>
        <planeGeometry args={[RW, RD]} />
        <meshStandardMaterial map={floorTex ?? undefined} color="#ffffff" roughness={kind === "living" ? 0.55 : 0.3} />
      </mesh>
      <mesh position={[0, RH / 2, zb]}><planeGeometry args={[RW, RH]} />{wallMat}</mesh>
      <mesh position={[-RW / 2, RH / 2, zc]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[RD, RH]} />{wallMat}</mesh>
      <mesh position={[RW / 2, RH / 2, zc]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[RD, RH]} />{wallMat}</mesh>
      <mesh position={[0, RH, zc]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[RW, RD]} /><meshStandardMaterial color="#f7f4ee" roughness={1} /></mesh>
      <pointLight position={[0, 2.3, Z0 - 1.6]} intensity={kind === "shower" ? 3.2 : 2.6} distance={9} color={light} />
      <pointLight position={[0, 1.6, Z0 - 0.4]} intensity={0.9} distance={5} color={light} />
      {kind === "living" && (
        <group>
          {/* rideaux de lin de part et d'autre de l'ouvrage, sur une tringle noire */}
          <Box s={[W + 1.4, 0.025, 0.025]} p={[0, sill + H + 0.22, Z0 - 0.1]} c="#1e1f22" m={0.6} r={0.4} />
          <Curtain x={-(W / 2 + 0.36)} w={0.62} h={sill + H + 0.2} z={Z0 - 0.12} />
          <Curtain x={W / 2 + 0.36} w={0.62} h={sill + H + 0.2} z={Z0 - 0.12} />
          {/* plinthes blanches */}
          <Box s={[RW, 0.08, 0.015]} p={[0, 0.04, zb + 0.008]} c="#f4f2ee" r={0.5} />
          <Box s={[0.015, 0.08, RD]} p={[-RW / 2 + 0.008, 0.04, zc]} c="#f4f2ee" r={0.5} />
          <Box s={[0.015, 0.08, RD]} p={[RW / 2 - 0.008, 0.04, zc]} c="#f4f2ee" r={0.5} />
          {/* tapis de laine, canapé trois places en tissu clair contre le mur du fond */}
          <Box s={[3.2, 0.012, 2.3]} p={[0, 0.006, zb + 2.0]} c="#e4ddd0" r={1} />
          <Box s={[2.4, 0.3, 0.95]} p={[0, 0.25, zb + 0.55]} c="#bdb5a8" r={1} round={0.04} />
          <Box s={[2.4, 0.5, 0.22]} p={[0, 0.6, zb + 0.16]} c="#bdb5a8" r={1} round={0.05} />
          {[-1.1, 1.1].map((x) => <Box key={x} s={[0.2, 0.5, 0.95]} p={[x * 1.09, 0.4, zb + 0.55]} c="#b5ad9f" r={1} round={0.06} />)}
          {[-0.73, 0, 0.73].map((x) => <Box key={`s${x}`} s={[0.72, 0.14, 0.72]} p={[x, 0.47, zb + 0.62]} c="#cfc8bc" r={1} round={0.05} />)}
          {[-0.73, 0, 0.73].map((x) => <Box key={`b${x}`} s={[0.7, 0.4, 0.16]} p={[x, 0.75, zb + 0.32]} c="#cfc8bc" r={1} round={0.06} />)}
          <Box s={[0.42, 0.4, 0.12]} p={[-0.85, 0.72, zb + 0.44]} c="#7f8f80" r={1} round={0.05} />
          <Box s={[0.4, 0.38, 0.12]} p={[0.85, 0.71, zb + 0.44]} c="#c49a6c" r={1} round={0.05} />
          {[[-1.1, 0.15], [1.1, 0.15], [-1.1, 0.95], [1.1, 0.95]].map(([x, dz]) => <Cyl key={`${x}${dz}`} r={0.018} h={0.1} p={[x, 0.05, zb + dz]} c="#2a2420" />)}
          {/* table basse ronde à plateau de marbre, pied central noir */}
          <Cyl r={0.48} h={0.03} p={[0, 0.42, zb + 1.85]} c="#efece6" rough={0.15} />
          <Cyl r={0.05} h={0.39} p={[0, 0.2, zb + 1.85]} c="#1e1f22" m={0.6} rough={0.4} />
          <Cyl r={0.22} h={0.015} p={[0, 0.008, zb + 1.85]} c="#1e1f22" m={0.6} rough={0.4} />
          <Box s={[0.26, 0.04, 0.2]} p={[0.12, 0.455, zb + 1.8]} c="#5a6b73" r={0.8} />
          {/* tableau encadré au-dessus du canapé : une photo de bord de mer */}
          <Box s={[1.5, 0.9, 0.03]} p={[0, 1.6, zb + 0.016]} c="#1e1f22" r={0.5} />
          <Optional><Photo url="/3d/plage.webp" size={[1.42, 0.8]} position={[0, 1.6, zb + 0.034]} lit /></Optional>
          {/* lampadaire, plante près de la fenêtre, suspension */}
          <Cyl r={0.15} h={0.02} p={[-1.75, 0.01, zb + 0.45]} c="#1e1f22" m={0.6} />
          <Cyl r={0.012} h={1.5} p={[-1.75, 0.76, zb + 0.45]} c="#1e1f22" m={0.6} />
          <Cyl r={0.17} rb={0.22} h={0.3} p={[-1.75, 1.62, zb + 0.45]} c="#f3ead8" e="#ffdcae" rough={0.9} />
          <Plant p={[W / 2 + 1.05, 0, Z0 - 0.45]} s={1.2} />
          <Plant p={[1.85, 0, zb + 0.4]} />
          <Cyl r={0.008} h={0.55} p={[0, RH - 0.27, zb + 1.85]} c="#1e1f22" />
          <Cyl r={0.22} rb={0.26} h={0.16} p={[0, RH - 0.6, zb + 1.85]} c="#f6efe2" e="#ffe2b8" rough={0.9} />
        </group>
      )}
      {kind === "kitchen" && (
        <group>
          {/* plan de travail le long du mur du fond, crédence, placards hauts, hotte, réfrigérateur */}
          <Box s={[4.2, 0.86, 0.62]} p={[-0.5, 0.43, zb + 0.32]} c="#ebe7df" r={0.4} />
          <Box s={[4.3, 0.04, 0.66]} p={[-0.5, 0.88, zb + 0.34]} c="#2e3135" r={0.25} />
          <Box s={[4.2, 0.62, 0.02]} p={[-0.5, 1.2, zb + 0.015]} c="#d9e0e1" r={0.2} />
          <Box s={[2.4, 0.72, 0.36]} p={[-1.4, 1.95, zb + 0.19]} c="#ebe7df" r={0.4} />
          <Box s={[0.9, 0.12, 0.5]} p={[1.0, 2.0, zb + 0.27]} c="#aeb4bb" m={0.85} r={0.3} />
          <Box s={[0.28, 0.5, 0.28]} p={[1.0, 2.35, zb + 0.2]} c="#aeb4bb" m={0.85} r={0.3} />
          <Box s={[0.85, 1.9, 0.72]} p={[2.5, 0.95, zb + 0.4]} c="#c4cad1" m={0.7} r={0.25} />
          {/* îlot central, tabourets, suspensions */}
          <Box s={[2.1, 0.88, 0.85]} p={[-0.3, 0.44, zb + 2.0]} c="#2f4f66" r={0.45} />
          <Box s={[2.2, 0.05, 0.95]} p={[-0.3, 0.9, zb + 2.0]} c="#ece9e2" r={0.2} />
          {[-0.9, -0.3, 0.3].map((x) => (
            <group key={x}>
              <Cyl r={0.17} h={0.06} p={[x, 0.68, zb + 2.75]} c="#26282c" />
              <Cyl r={0.02} h={0.66} p={[x, 0.33, zb + 2.75]} c="#bfc5cc" m={0.8} />
            </group>
          ))}
          {[-0.8, 0.2].map((x) => (
            <group key={x}>
              <Cyl r={0.008} h={0.7} p={[x, 2.4, zb + 2.0]} c="#222" />
              <Ball r={0.16} p={[x, 2.0, zb + 2.0]} c="#fff1d6" e="#ffdca0" />
            </group>
          ))}
          <Ball r={0.11} p={[-0.3, 1.02, zb + 2.0]} c="#d6532a" />
          <Ball r={0.1} p={[-0.1, 1.01, zb + 1.9]} c="#e6b43a" />
        </group>
      )}
      {kind === "shower" && (
        <group>
          {/* douche à l'italienne : receveur, parois de verre, pommeau de pluie */}
          <Box s={[2.3, 0.05, 1.3]} p={[1.9, 0.025, zb + 0.75]} c="#c9cfd3" r={0.3} />
          <Box s={[2.3, 2.1, 0.015]} p={[1.9, 1.05, zb + 1.42]} c="#cfe8f2" r={0.05} opacity={0.22} />
          <Box s={[0.015, 2.1, 1.3]} p={[0.75, 1.05, zb + 0.75]} c="#cfe8f2" r={0.05} opacity={0.22} />
          <Cyl r={0.014} h={0.55} p={[2.75, 2.15, zb + 0.14]} c="#c9ced4" m={0.9} rough={0.2} />
          <mesh position={[2.75, 2.3, zb + 0.46]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.17, 0.17, 0.02, 28]} /><meshStandardMaterial color="#d3d8dd" metalness={0.9} roughness={0.2} /></mesh>
          <Cyl r={0.016} h={1.0} p={[2.75, 1.4, zb + 0.06]} c="#c9ced4" m={0.9} rough={0.2} />
          {/* meuble vasque en bois, plan en marbre, vasque, robinet, miroir et bandeau lumineux */}
          <Box s={[1.5, 0.78, 0.5]} p={[-1.8, 0.39, zb + 0.28]} c="#8c6a48" r={0.5} />
          <Box s={[1.56, 0.04, 0.54]} p={[-1.8, 0.8, zb + 0.29]} c="#f1eee8" r={0.15} />
          <Cyl r={0.23} h={0.09} p={[-1.8, 0.86, zb + 0.32]} c="#fbfbfb" rough={0.15} />
          <Cyl r={0.012} h={0.2} p={[-1.8, 0.93, zb + 0.1]} c="#d0d5db" m={0.95} rough={0.15} />
          <Box s={[1.2, 0.95, 0.02]} p={[-1.8, 1.6, zb + 0.015]} c="#b8c6d4" m={0.95} r={0.05} />
          <Box s={[1.2, 0.04, 0.05]} p={[-1.8, 2.15, zb + 0.05]} c="#fffaf0" e="#fff0cf" />
          <Box s={[0.5, 0.05, 0.3]} p={[-0.2, 1.1, zb + 0.16]} c="#f6f6f4" r={0.9} />
          <Cyl r={0.15} h={0.35} p={[0.3, 0.17, zb + 1.6]} c="#d6d0c4" />
          <Ball r={0.3} p={[0.3, 0.62, zb + 1.6]} c="#4b8553" />
        </group>
      )}
    </group>
  );
}

export function Surroundings({ W, H, stage, room, texture = 512, depth = RD0 }: { W: number; H: number; stage: Stage; room?: Room; texture?: number; depth?: number }) {
  const sill = stage.sill ?? 0;
  const T = 0.3;
  const reach = 60; // la façade déborde loin de chaque côté : aucun bout de mur visible
  const high = 14;
  const topH = high - sill - H;
  // soubassement : bande d'enduit plus sombre et légèrement en saillie au pied de la façade (protège des éclaboussures)
  const PLINTH = 0.45;
  const plinthColor = useMemo(() => `#${new THREE.Color(stage.wall).multiplyScalar(0.62).getHexString()}`, [stage.wall]);
  const plinth = (w: number, x: number) => <WallBox s={[w, PLINTH, 0.02]} p={[x, PLINTH / 2, 0.01]} color={plinthColor} texture={texture} />;
  // pan de façade, doublé côté pièce d'une peinture d'intérieur claire (la couleur choisie est celle de l'extérieur)
  const wall = (w: number, h: number, x: number, y: number) => (
    <>
      <WallBox s={[w, h, T]} p={[x, y, -T / 2]} color={stage.wall} texture={texture} />
      <WallBox s={[w, h, 0.004]} p={[x, y, -T - 0.002]} color="#ece6dc" texture={texture} />
    </>
  );
  const [trav, grass] = useMemo(() => (typeof document === "undefined" ? [null, null] : [travertineTex(), grassTex()]), []);
  return (
    <group>
      {wall(reach, high, -(W / 2 + reach / 2), high / 2)}
      {wall(reach, high, W / 2 + reach / 2, high / 2)}
      {sill > 0 && wall(W, sill, 0, sill / 2)}
      {wall(W, topH, 0, sill + H + topH / 2)}
      {plinth(reach, -(W / 2 + reach / 2))}
      {plinth(reach, W / 2 + reach / 2)}
      {sill > PLINTH && plinth(W, 0)}
      {/* ni appui ni auvent : l'ouvrage reste seul dans le mur, rien ne perturbe la vue */}
      {/* pièce derrière la vitre, toujours là : on peut entrer regarder l'ouvrage depuis l'intérieur */}
      <Interior kind={room ?? "living"} W={W} H={H} sill={sill} depth={depth} />
      {/* terrasse en travertin le long de la façade, trois marches vers le jardin, pelouse jusqu'à la plage (photo) */}
      <mesh position={[0, -0.05, TERRACE / 2]} receiveShadow><boxGeometry args={[60, 0.1, TERRACE]} /><meshStandardMaterial map={trav ?? undefined} color="#ffffff" roughness={0.6} /></mesh>
      {[1, 2, 3].map((k) => (
        <mesh key={k} position={[0, (-STEP * k - 0.6) / 2, TERRACE + TREAD * (k - 0.5)]} receiveShadow castShadow>
          <boxGeometry args={[60, 0.6 - STEP * k, TREAD]} />
          <meshStandardMaterial map={trav ?? undefined} color="#f6efe2" roughness={0.6} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -STEP * 3, (TERRACE + 3 * TREAD + BEACH) / 2]} receiveShadow>
        <planeGeometry args={[80, BEACH - TERRACE - 3 * TREAD]} />
        <meshStandardMaterial map={grass ?? undefined} color={grass ? "#ffffff" : stage.ground} roughness={1} />
      </mesh>
      <Optional><Photo url="/3d/plage.webp" size={[44, 44 / 1.78]} position={[0, 2.2, BEACH]} /></Optional>
      <fog attach="fog" args={[stage.sky, 18, 60]} />
      <color attach="background" args={[stage.sky]} />
    </group>
  );
}

