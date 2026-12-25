"use client";
import { ContactShadows, Line as DLine, OrbitControls, RoundedBox, useTexture } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, LocateFixed, Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { cwGrid, nacoBlades } from "@/lib/calc";
import { type MeshData, mitredFrameSides } from "@/lib/joinery/geometry";
import { DORMANT_SLIDING, SASH, scaledSection } from "@/lib/joinery/profiles";
import { fromEngine } from "@/lib/joinery/units";
import { QUALITIES, QUALITY, type Quality, type QualitySettings, readQuality, saveQuality } from "@/lib/joinery/quality";
import { useI18n } from "@/lib/i18n";
import { FINISHES, type FinishId, HIDDEN_OPENINGS, type Line, OPENINGS_BY_CATEGORY, leafMarks, leafMotion, splitOf, standardSizes } from "@/lib/model";
import { cap } from "./quote/line";
import { FinishSwatch } from "./Swatch";
import { Optional, rnd, type Room, roomBox, roomDepth, type Stage, Surroundings } from "./Stage3D";

export type { Stage };

export type Viewable = Pick<Line, "category" | "opening" | "leaves" | "direction" | "leafCfg" | "shutter" | "control" | "guard" | "infill" | "finish" | "glassType" | "thickness" | "pattern" | "range" | "extras" | "width" | "height" | "splitAt" | "battement"> & Partial<Pick<Line, "rows" | "cwSystem" | "cwColW" | "cwRowH" | "cwVents">>;

// ---------- Matériaux ----------
const GLASS: Record<string, { color: string; opacity: number; rough: number; metal: number; env?: number; coat?: number }> = {
  clair: { color: "#c4e4f6", opacity: 0.3, rough: 0.03, metal: 0 },
  "teinte-bronze": { color: "#8a6a45", opacity: 0.5, rough: 0.05, metal: 0 },
  "teinte-gris": { color: "#5d6672", opacity: 0.5, rough: 0.05, metal: 0 },
  "teinte-vert": { color: "#4f7d63", opacity: 0.5, rough: 0.05, metal: 0 },
  reflechissant: { color: "#3f8ce4", opacity: 0.95, rough: 0.12, metal: 0.55, env: 1.2, coat: 0.25 }, // reflet doux : un reflet trop fort blanchissait le bleu sur téléphone // antélio bleu : bleu franc à couche réfléchissante qui reflète le ciel, on ne voit presque pas dedans
  feuillete: { color: "#bcd7f4", opacity: 0.35, rough: 0.05, metal: 0 },
  trempe: { color: "#cfe6ff", opacity: 0.28, rough: 0.05, metal: 0 },
  depoli: { color: "#ffffff", opacity: 0.8, rough: 0.9, metal: 0 },
};

type Ctx = { quality: QualitySettings; tint: string; pattern: string; thickness: string; patTex: THREE.Texture | null; hex: string; metal: number; rough: number; hw: string; hwMetal: number; mapH: THREE.Texture | null; mapV: THREE.Texture | null; normH: THREE.Texture | null; normV: THREE.Texture | null; normScale: number; highlight: string | null; glass: (typeof GLASS)[string]; reduced: boolean; marks: boolean; size: number };
const SceneCtx = createContext<Ctx>({ quality: QUALITY.balanced, tint: "#f2faff", pattern: "none", thickness: "5", patTex: null, hex: "#ffffff", metal: 0.25, rough: 0.46, hw: "#cdd2d8", hwMetal: 0.9, mapH: null, mapV: null, normH: null, normV: null, normScale: 0, highlight: null, glass: GLASS.clair, reduced: false, marks: false, size: 1 });
const useScene = () => useContext(SceneCtx);

// ---------- Mouvement : ressort critiquement amorti (accélère puis freine, sans rebond ni saccade) ----------
function useSpring(target: number, apply: (x: number) => void, omega = 7) {
  const st = useRef({ x: 0, v: 0 });
  const applyRef = useRef(apply);
  const invalidate = useThree((s) => s.invalidate);
  const { reduced } = useScene();
  useLayoutEffect(() => {
    applyRef.current = apply; // toujours la dernière fonction, sans lire de ref pendant le rendu
    applyRef.current(st.current.x);
  });
  useEffect(() => invalidate(), [target, invalidate]);
  useFrame((_, dt) => {
    const s = st.current;
    if (Math.abs(s.x - target) < 1e-4 && Math.abs(s.v) < 1e-4) {
      if (s.x !== target) {
        s.x = target;
        s.v = 0;
        applyRef.current(s.x);
      }
      return;
    }
    const d = Math.min(dt, 0.05);
    const w = reduced ? 60 : omega;
    const x = s.x - target;
    const tmp = (s.v + w * x) * d;
    const e = Math.exp(-w * d);
    s.x = target + (x + tmp) * e;
    s.v = (s.v - w * tmp) * e;
    applyRef.current(s.x);
    invalidate();
  });
}

// Quincaillerie (poignées, charnières) dans le ton du profilé : blanche sur du blanc, noire sur du noir ou de l'anthracite, noire sur du faux bois, sinon acier brossé.
const hardwareColor = (finish: string) => {
  const f = FINISHES.find((x) => x.id === finish);
  if (!f) return "#cdd2d8";
  if (f.group === "fauxbois") return "#1d1e21";
  if (finish === "blanc") return "#f3f3f1";
  if (finish === "noir" || finish === "anthracite") return "#1a1b1e";
  return "#cdd2d8";
};

// ---------- Pièces de base ----------
// Veinage du bois : stries claires et sombres dans le sens du fil, teintées par la couleur choisie (faux bois = aluminium décor bois).
function woodTexture(hex: string, vertical: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 1024; // net de près : environ 1 mm par pixel sur les profilés
  const x = c.getContext("2d")!;
  x.scale(4, 4); // dessin sur une grille de 256
  x.fillStyle = hex;
  x.fillRect(0, 0, 256, 256);
  const r = rnd(vertical ? 31 : 17);
  for (let i = 0; i < 260; i++) {
    const dark = r() > 0.45;
    x.strokeStyle = dark ? `rgba(30,15,5,${0.06 + r() * 0.16})` : `rgba(255,230,190,${0.05 + r() * 0.1})`;
    x.lineWidth = 0.6 + r() * 1.8;
    const a = r() * 256;
    const b = r() * 256;
    const len = 60 + r() * 190;
    const w = (r() - 0.5) * 6;
    x.beginPath();
    if (vertical) {
      x.moveTo(a, b);
      x.quadraticCurveTo(a + w, b + len / 2, a, b + len);
    } else {
      x.moveTo(b, a);
      x.quadraticCurveTo(b + len / 2, a + w, b + len, a);
    }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Grain de surface du profilé, visible de près : stries de brossage (anodisé) ou peau d'orange très fine (laqué), en carte de normales.
// Une seule texture par type, partagée ; la version verticale est la même tournée d'un quart de tour (les stries suivent le montant).
const surfaces = new Map<string, [THREE.Texture, THREE.Texture]>();
function surfaceNormals(brushed: boolean) {
  const key = brushed ? "brushed" : "peel";
  const hit = surfaces.get(key);
  if (hit) return hit;
  const N = 512;
  const h = new Float32Array(N * N);
  const r = rnd(brushed ? 5 : 13);
  if (brushed) {
    // stries horizontales de longueurs et de profondeurs variées
    for (let i = 0; i < 2600; i++) {
      const y = Math.floor(r() * N), x0 = Math.floor(r() * N), len = 40 + r() * 400, a = (r() - 0.5) * 0.9;
      for (let k = 0; k < len; k++) h[y * N + ((x0 + k) % N)] += a;
    }
  } else {
    // bosses douces et serrées : peau d'orange d'une peinture poudre
    for (let i = 0; i < 5200; i++) {
      const cx = r() * N, cy = r() * N, rad = 2 + r() * 4, a = (r() - 0.5) * 0.5;
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const f = 1 - Math.hypot(dx, dy) / rad;
        if (f > 0) h[((Math.floor(cy) + dy + N) % N) * N + ((Math.floor(cx) + dx + N) % N)] += a * f * f;
      }
    }
  }
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d")!;
  const img = x.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const nx = -(h[y * N + ((i + 1) % N)] - h[y * N + ((i - 1 + N) % N)]);
    const ny = h[((y + 1) % N) * N + i] - h[((y - 1 + N) % N) * N + i];
    const l = Math.hypot(nx, ny, 1);
    const o = (y * N + i) * 4;
    img.data[o] = (nx / l) * 127.5 + 127.5;
    img.data[o + 1] = (ny / l) * 127.5 + 127.5;
    img.data[o + 2] = (1 / l) * 127.5 + 127.5;
    img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const make = (rot: number) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 4); // UV en mètres sur les profilés : un carreau tous les 25 cm
    t.center.set(0.5, 0.5);
    t.rotation = rot;
    t.anisotropy = 8;
    return t;
  };
  const pair: [THREE.Texture, THREE.Texture] = [make(0), make(Math.PI / 2)];
  surfaces.set(key, pair);
  return pair;
}

function ProfileMat({ vertical = false, hl = false, soft = 1 }: { vertical?: boolean; hl?: boolean; soft?: number }) {
  const { hex, metal, rough, mapH, mapV, normH, normV, normScale } = useScene();
  const map = vertical ? mapV : mapH;
  const norm = vertical ? normV : normH;
  return <meshStandardMaterial color={map ? "#ffffff" : hex} map={map ?? undefined} normalMap={norm ?? undefined} normalScale={[normScale, normScale]} metalness={metal * soft} roughness={rough} emissive={hl ? "#ff6a00" : "#000000"} emissiveIntensity={hl ? 0.9 : 0} />;
}

function Bar({ size, position, element, rotation }: { size: [number, number, number]; position: [number, number, number]; element: string; rotation?: [number, number, number] }) {
  const { highlight } = useScene();
  const [sx, sy, sz] = size;
  return (
    <RoundedBox args={size} radius={Math.min(0.004, Math.min(sx, sy) / 3, sz / 3)} smoothness={2} position={position} rotation={rotation} castShadow receiveShadow>
      <ProfileMat vertical={sy > sx} hl={highlight === element} />
    </RoundedBox>
  );
}

// Cadre à coupes d'onglet à 45° construit sur une vraie section de profilé (caisson à chambres, feuillure de vitrage, goutte d'eau : voir lib/joinery/profiles.ts),
// à la largeur et à la profondeur de la gamme choisie. Quatre côtés séparés : la mise en valeur d'une traverse ou d'un montant reste possible.
const toGeometry = (d: MeshData) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(d.normals, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(d.uvs, 2));
  if (d.indices) g.setIndex(new THREE.BufferAttribute(d.indices, 1));
  return g;
};
function ProfiledFrame({ w, h, t, depth, kind, hEl, vEl }: { w: number; h: number; t: number; depth: number; kind: "dormant" | "sash"; hEl: string; vEl: string }) {
  const { highlight, quality } = useScene();
  const section = kind === "dormant" ? DORMANT_SLIDING : SASH;
  const geos = useMemo(() => mitredFrameSides(scaledSection(section, fromEngine(t), fromEngine(depth)), fromEngine(w), fromEngine(h)).map(toGeometry), [w, h, t, depth, section]);
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]); // libère la mémoire GPU quand les dimensions changent ou au démontage
  // trait de coupe d'onglet aux quatre angles, sur les deux faces : la ligne fine qu'on voit de près sur un vrai cadre assemblé
  const face = Math.max(...section.outer.filter(([, y]) => Math.abs(y) >= section.depth / 2 - 1e-6).map(([x]) => x)) / section.width; // part de la largeur à pleine profondeur
  const a = (t * face) / 2;
  const seam = <meshBasicMaterial color="#000000" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} />;
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <ProfileMat vertical={i >= 2} hl={highlight === (i >= 2 ? vEl : hEl)} />
        </mesh>
      ))}
      {quality.fineDetail && ([[-1, 1], [1, 1], [-1, -1], [1, -1]] as const).flatMap(([sx, sy]) =>
        [1, -1].map((sz) => (
          <mesh key={`${sx}${sy}${sz}`} position={[sx * (w / 2 - a), sy * (h / 2 - a), sz * (depth / 2 + 0.0002)]} rotation={[0, 0, (sx * sy * Math.PI) / 4]}>
            <planeGeometry args={[t * face * Math.SQRT2, 0.0007]} />
            {seam}
          </mesh>
        )),
      )}
    </group>
  );
}

// Joint d'étanchéité noir qui borde le vitrage, bien visible comme sur une fenêtre posée.
function Gasket({ w, h, depth }: { w: number; h: number; depth: number }) {
  const g = 0.0055; // un vrai joint est fin : un liseré, pas un cadre noir
  const m = <meshStandardMaterial color="#1b1c1f" roughness={0.62} metalness={0} />; // caoutchouc EPDM : satiné, pas mat
  const d = depth * 0.4;
  return (
    <group>
      <mesh position={[0, h / 2 - g / 2, 0]}><boxGeometry args={[w, g, d]} />{m}</mesh>
      <mesh position={[0, -h / 2 + g / 2, 0]}><boxGeometry args={[w, g, d]} />{m}</mesh>
      <mesh position={[-w / 2 + g / 2, 0, 0]}><boxGeometry args={[g, h - 2 * g, d]} />{m}</mesh>
      <mesh position={[w / 2 - g / 2, 0, 0]}><boxGeometry args={[g, h - 2 * g, d]} />{m}</mesh>
    </group>
  );
}

// Texture du motif de verre (carreau répété) : sert de couleur et de relief, pour que granité, martelé, cathédrale et cannelé se voient en 3D.
function patternTexture(pattern: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = x.fillStyle = "rgba(15,23,42,.55)";
  x.lineWidth = 3;
  const r = rnd(7);
  if (pattern === "granite") for (let i = 0; i < 420; i++) { x.beginPath(); x.arc(r() * 128, r() * 128, 0.8 + r() * 1.6, 0, 7); x.fill(); }
  if (pattern === "martele") for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 12, 0, 7); x.stroke(); }
  if (pattern === "cathedrale") for (let j = 0; j < 8; j++) { x.beginPath(); for (let i = 0; i <= 128; i += 4) x.lineTo(i, 8 + j * 16 + Math.sin((i / 128) * Math.PI * 4) * 5); x.stroke(); }
  if (pattern === "cannele") for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(4 + i * 8, 0); x.lineTo(4 + i * 8, 128); x.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Verre : l'épaisseur choisie (4 à 10 mm) donne celle de la vitre ; un double vitrage (4/12/4) montre deux vitres séparées par la lame d'air.
// Le motif est porté par la vitre extérieure.
function Pane({ w, h, position, thick }: { w: number; h: number; position?: [number, number, number]; thick?: number }) {
  const { glass, thickness, patTex, quality, tint } = useScene();
  const tex = useMemo(() => {
    if (!patTex) return null;
    const t = patTex.clone();
    t.repeat.set(Math.max(1, w / 0.12), Math.max(1, h / 0.12));
    t.needsUpdate = true;
    return t;
  }, [patTex, w, h]);
  if (w <= 0.001 || h <= 0.001) return null;
  const [a, gap, b] = thickness.split("/").map((n) => Number(n) / 1000);
  const layers = thick ? [{ z: 0, t: thick, motif: true }] : gap ? [{ z: -(gap + a) / 2, t: a, motif: true }, { z: (gap + b) / 2, t: b, motif: false }] : [{ z: 0, t: a, motif: true }];
  // vitrage physique (élevé) : le verre transmet la scène derrière lui, réfracte (indice 1,5) et reflète l'environnement selon l'angle de vue ; un miroir (antélio) reste un métal.
  // Autres profils : verre transparent simple avec reflets de l'environnement, bien moins coûteux pour le GPU.
  const physical = quality.transmission && glass.metal < 0.5;
  return (
    <group position={position}>
      {layers.map((l, i) => (
        <mesh key={i} position={[0, 0, l.z]}>
          <boxGeometry args={[w, h, l.t]} />
          {physical ? (
            <meshPhysicalMaterial color={tint} map={l.motif ? tex : null} bumpMap={l.motif ? tex : null} bumpScale={1.5} transmission={1} thickness={l.t * 8} ior={1.5} roughness={glass.rough} metalness={0} specularIntensity={1} envMapIntensity={1.6} attenuationColor={glass.color} attenuationDistance={0.6} clearcoat={0} />
          ) : (
            <meshPhysicalMaterial color={glass.color} map={l.motif ? tex : null} bumpMap={l.motif ? tex : null} bumpScale={1.5} transparent opacity={glass.opacity} roughness={glass.rough} metalness={glass.metal} clearcoat={glass.coat ?? 1} clearcoatRoughness={0.03} depthWrite={false} envMapIntensity={glass.env ?? (glass.metal > 0.5 ? 3.2 : 1.8)} />
          )}
        </mesh>
      ))}
    </group>
  );
}

function Panel({ w, h, position }: { w: number; h: number; position?: [number, number, number] }) {
  const depth = 0.02;
  const n = Math.max(0, Math.floor((h - 0.06) / 0.085)); // une lame environ tous les 8,5 cm : panneau à lames horizontales
  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, depth]} />
        <ProfileMat soft={0.5} />
      </mesh>
      {([1, -1] as const).map((f) => (
        <group key={f} position={[0, 0, f * (depth / 2 + 0.0008)]}>
          {Array.from({ length: n }, (_, i) => (
            <mesh key={i} position={[0, -h / 2 + 0.03 + (i + 1) * ((h - 0.06) / (n + 1)), 0]}>
              <boxGeometry args={[Math.max(0.01, w - 0.02), 0.0032, 0.0016]} />
              <meshStandardMaterial color="#14161a" roughness={1} transparent opacity={0.55} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

// Corps d'un vantail centré sur l'origine : cadre (traverses, montants) + remplissage selon la catégorie.
// Étiquette dessinée dans la scène (sprite) : suit l'objet qui bouge, sans calque HTML.
function Label({ text, position, h }: { text: string; position: [number, number, number]; h: number }) {
  const made = useMemo(() => {
    if (typeof document === "undefined") return null;
    const font = "bold 40px Helvetica, Arial, sans-serif";
    const c = document.createElement("canvas");
    const x = c.getContext("2d")!;
    x.font = font;
    const w = Math.ceil(x.measureText(text).width) + 30;
    c.width = w;
    c.height = 64;
    x.font = font;
    x.fillStyle = "rgba(255,255,255,.96)";
    x.strokeStyle = "#334155";
    x.lineWidth = 3;
    x.beginPath();
    x.roundRect(2, 2, w - 4, 60, 10);
    x.fill();
    x.stroke();
    x.fillStyle = "#0f172a";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(text, w / 2, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { tex, aspect: w / 64 };
  }, [text]);
  useEffect(() => () => made?.tex.dispose(), [made]);
  if (!made) return null;
  return (
    <sprite position={position} scale={[h * made.aspect, h, 1]} renderOrder={10}>
      <spriteMaterial map={made.tex} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}

// Repère du vantail (V1, F1…).
function Tag({ text, y }: { text: string; y: number }) {
  const { marks, size } = useScene();
  if (!marks) return null;
  return <Label text={text} position={[0, y, 0.04]} h={0.04 + 0.05 * size} />;
}

function LeafBody({ w, h, v, infill, depth = 0.034, mark }: { w: number; h: number; v: Viewable; infill: Viewable["infill"]; depth?: number; mark?: string }) {
  const t = 0.04;
  const iw = w - 2 * t;
  const ih = h - 2 * t;
  const isDoor = v.category === "porte";
  const split = splitOf({ infill, splitAt: v.splitAt });
  return (
    <group>
      <ProfiledFrame kind="sash" w={w} h={h} t={t} depth={depth} hEl="el.sashH" vEl="el.sashV" />
      {isDoor && infill === "pleine" && <Panel w={iw} h={ih} />}
      {isDoor && infill === "semi" && (
        <>
          <group position={[0, ih * 0.5 - (ih * split) / 2, 0]}>
            <Pane w={iw} h={ih * split} />
            <Gasket w={iw} h={ih * split} depth={depth} />
          </group>
          <Bar element="el.mid" size={[iw, 0.04, depth]} position={[0, ih * 0.5 - ih * split, 0]} />
          <Panel w={iw} h={ih * (1 - split) - 0.04} position={[0, -ih * 0.5 + (ih * (1 - split)) / 2 - 0.02, 0]} />
        </>
      )}
      {isDoor && infill === "traverse" && (
        <>
          {/* traverse intermédiaire et deux vitrages, chacun avec son joint fin */}
          <Bar element="el.mid" size={[iw, 0.05, depth]} position={[0, ih * 0.5 - ih * split, 0]} />
          <group position={[0, ih * 0.5 - (ih * split) / 2, 0]}>
            <Pane w={iw} h={ih * split - 0.025} />
            <Gasket w={iw} h={ih * split - 0.025} depth={depth} />
          </group>
          <group position={[0, -ih * 0.5 + (ih * (1 - split)) / 2, 0]}>
            <Pane w={iw} h={ih * (1 - split) - 0.025} />
            <Gasket w={iw} h={ih * (1 - split) - 0.025} depth={depth} />
          </group>
        </>
      )}
      {!(isDoor && infill !== "vitree") && (
        <>
          <Pane w={iw} h={ih} />
          <Gasket w={iw} h={ih} depth={depth} />
        </>
      )}
      {mark && <Tag text={mark} y={h * 0.22} />}
    </group>
  );
}

function Handle({ position, kind = "grip", dir = 1 }: { position: [number, number, number]; kind?: "grip" | "lever" | "crem"; dir?: 1 | -1 }) {
  const { hw, hwMetal } = useScene();
  const metal = <meshStandardMaterial color={hw} metalness={hwMetal} roughness={hwMetal > 0.5 ? 0.25 : 0.45} />;
  if (kind === "grip")
    return (
      <group position={position}>
        {/* poignée encastrée d'un coulissant : plaque ovale dans le ton du profilé, fente noire au centre */}
        <RoundedBox args={[0.046, 0.15, 0.006]} radius={0.018} smoothness={3} castShadow><ProfileMat soft={0.6} /></RoundedBox>
        <RoundedBox args={[0.016, 0.085, 0.01]} radius={0.008} smoothness={3} position={[0, 0.004, 0.003]}><meshStandardMaterial color="#0c0d0f" roughness={0.7} /></RoundedBox>
      </group>
    );
  if (kind === "crem")
    return (
      <group position={position}>
        {/* crémone de fenêtre battante : rosace et poignée qui pend */}
        <RoundedBox args={[0.024, 0.12, 0.005]} radius={0.004} smoothness={2} castShadow>{metal}</RoundedBox>
        <RoundedBox args={[0.016, 0.085, 0.02]} radius={0.007} smoothness={2} position={[0, -0.035, 0.013]} castShadow>{metal}</RoundedBox>
        <RoundedBox args={[0.016, 0.02, 0.05]} radius={0.006} smoothness={2} position={[0, 0.006, 0.03]} castShadow>{metal}</RoundedBox>
      </group>
    );
  return (
    <group position={position}>
      {/* plaque, béquille horizontale tournée vers l'intérieur du vantail, barillet de serrure dessous */}
      <RoundedBox args={[0.032, 0.2, 0.006]} radius={0.003} smoothness={2} castShadow>{metal}</RoundedBox>
      <RoundedBox args={[0.12, 0.018, 0.016]} radius={0.006} smoothness={2} position={[dir * 0.045, 0.045, 0.014]} castShadow>{metal}</RoundedBox>
      <mesh position={[0, -0.04, 0.005]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.011, 0.011, 0.005, 20]} />{metal}</mesh>
      <mesh position={[0, -0.04, 0.0082]}><boxGeometry args={[0.003, 0.012, 0.001]} /><meshStandardMaterial color="#0d0f12" /></mesh>
    </group>
  );
}

// Paumelles : 2 ou 3 charnières métalliques sur le côté des gonds, avec leur axe (fiche) visible.
function Hinges({ h, x }: { h: number; x: number }) {
  const { hw, hwMetal } = useScene();
  const metal = <meshStandardMaterial color={hw} metalness={hwMetal} roughness={0.38} />;
  const ys = h > 1.2 ? [h / 2 - 0.2, 0, -h / 2 + 0.2] : [h / 2 - 0.15, -h / 2 + 0.15];
  return (
    <group position={[x, 0, 0.024]}>
      {ys.map((y) => (
        <group key={y} position={[0, y, 0]}>
          <RoundedBox args={[0.028, 0.1, 0.014]} radius={0.003} smoothness={2} castShadow>{metal}</RoundedBox>
          <mesh><cylinderGeometry args={[0.009, 0.009, 0.11, 14]} />{metal}</mesh>
        </group>
      ))}
    </group>
  );
}

// Dormant : cadre fixe autour de l'ouverture.
// Rails d'un coulissant : un par vantail, répartis dans la profondeur du dormant (même calcul pour les rails et les vantaux).
const lanes = (n: number, depth: number) => {
  const room = depth * 0.9;
  const leafDepth = Math.min(0.034, room / n);
  const lane = n > 1 ? (room - leafDepth) / (n - 1) : 0;
  return { leafDepth, z: (i: number) => (i - (n - 1) / 2) * lane };
};

function Dormant({ W, H, t, depth, sliding = 0 }: { W: number; H: number; t: number; depth: number; sliding?: number }) {
  const dark = <meshStandardMaterial color="#101215" roughness={0.9} />;
  return (
    <group position={[0, H / 2, 0]}>
      <ProfiledFrame kind="dormant" w={W} h={H} t={t} depth={depth} hEl="el.dormantH" vEl="el.dormantV" />
      {/* lumières d'évacuation de l'eau, en bas du dormant */}
      {[-0.28, 0.28].map((k) => <mesh key={k} position={[k * W, -H / 2 + t * 0.78, depth / 2 + 0.0062]}><boxGeometry args={[0.04, 0.004, 0.002]} />{dark}</mesh>)}
      {sliding > 0 && (
        <>
          {/* rails de guidage sur le dormant bas (un par vantail), gorge noire sous le dormant haut */}
          {Array.from({ length: sliding }, (_, i) => lanes(sliding, depth).z(i)).map((z) => (
            <RoundedBox key={z} args={[W - 2 * t, 0.014, 0.006]} radius={0.002} smoothness={2} position={[0, -H / 2 + t + 0.005, z]} castShadow>
              <meshStandardMaterial color="#b4bac2" metalness={0.85} roughness={0.3} />
            </RoundedBox>
          ))}
          <mesh position={[0, H / 2 - t - 0.0015, 0]}><boxGeometry args={[W - 2 * t, 0.003, depth * 0.55]} /><meshStandardMaterial color="#26282c" roughness={0.9} /></mesh>
        </>
      )}
    </group>
  );
}

// ---------- Fenêtres et portes coulissantes ----------
function SlideLeaf({ closedX, openX, z, depth, w, h, v, target, side, mark, onToggle }: { closedX: number; openX: number; z: number; depth: number; side: -1 | 1; mark: string; w: number; h: number; v: Viewable; target: number; onToggle: Grab }) {
  const g = useRef<THREE.Group>(null);
  useSpring(target, (x) => g.current && (g.current.position.x = THREE.MathUtils.lerp(closedX, openX, x)), v.category === "porte" ? 5.5 : 7);
  return (
    <group ref={g} position={[closedX, 0, z]} onPointerDown={onToggle} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
      <LeafBody w={w} h={h} v={v} infill={v.infill} mark={mark} depth={depth} />
      <Handle position={[side * (w / 2 - 0.05), 0, z >= 0 ? depth / 2 + 0.003 : -depth / 2 - 0.003]} />
    </group>
  );
}

// Un rail par vantail, répartis dans la profondeur du dormant : chaque vantail glisse jusqu'au bout, à gauche ou à droite, devant ou derrière les autres.
function Sliding({ v, W, H, t, depth, amounts, bind }: { v: Viewable; W: number; H: number; t: number; depth: number; amounts: number[]; bind: Bind }) {
  const n = v.leaves;
  const { leafDepth, z } = lanes(n, depth);
  const w = W - 2 * t;
  const h = H - 2 * t;
  const ov = 0.04;
  const lv = (w + (n - 1) * ov) / n;
  const x = (i: number) => -w / 2 + lv / 2 + i * (lv - ov);
  const motion = leafMotion(v);
  const marks = leafMarks(v);
  return (
    <group position={[0, H / 2, 0]}>
      {motion.map(({ slide, travel }, i) =>
        slide === 0 ? (
          <group key={i} position={[x(i), 0, z(i)]}>
            <LeafBody w={lv} h={h} v={v} infill={v.infill} mark={marks[i]} depth={leafDepth} />
          </group>
        ) : (
          <SlideLeaf key={i} closedX={x(i)} openX={x(i) + slide * travel * (lv - ov)} side={slide === 1 ? 1 : -1} mark={marks[i]} z={z(i)} depth={leafDepth} w={lv} h={h} v={v} target={amounts[i] ?? 0} onToggle={bind(i, "x", slide)} />
        ),
      )}
    </group>
  );
}

// ---------- Ouvrants : battant, oscillo-battant, soufflet ----------
function CasementLeaf({ hingeLeft, px, lv, h, v, mode, amount, mark, onToggle }: { hingeLeft: boolean; mark: string; px: number; lv: number; h: number; v: Viewable; mode: "turn" | "tilt"; amount: number; onToggle: Grab }) {
  const turn = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const side = hingeLeft ? -1 : 1;
  const soufflet = v.opening === "soufflet";
  const oscillo = v.opening === "oscillo";
  const turnT = !soufflet && mode === "turn" ? amount : 0;
  const tiltT = oscillo ? (mode === "tilt" ? amount : 0) : soufflet ? amount : 0;
  useSpring(turnT, (x) => turn.current && (turn.current.rotation.y = side * x * 1.75), 6);
  useSpring(tiltT, (x) => tilt.current && (tilt.current.rotation.x = soufflet ? -x * 0.62 : x * 0.2), 6.5);
  // pivot : charnière verticale (battant), bas du vantail (oscillant) ou haut du vantail (soufflet)
  const hx = px + (hingeLeft ? -lv / 2 : lv / 2);
  const pivotY = soufflet ? h / 2 : -h / 2;
  return (
    <group ref={turn} position={[hx, 0, 0]} onPointerDown={onToggle} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
      {/* origine = centre du vantail à la hauteur du pivot ; la rotation « tilt » tourne autour d'un axe horizontal passant par là */}
      <group position={[px - hx, pivotY, 0]}>
        <group ref={tilt}>
          <group position={[0, -pivotY, 0]}>
            <LeafBody w={lv} h={h} v={v} infill={v.infill} mark={mark} />
            <Handle kind={v.category === "porte" ? "lever" : "crem"} dir={side as 1 | -1} position={[-side * (lv / 2 - 0.05), 0, 0.02]} />
            <Hinges h={h} x={side * (lv / 2 - 0.004)} />
          </group>
        </group>
      </group>
    </group>
  );
}

function Casement({ v, W, H, t, amounts, mode, bind }: { v: Viewable; W: number; H: number; t: number; amounts: number[]; mode: "turn" | "tilt"; bind: Bind }) {
  const n = v.leaves;
  const w = W - 2 * t;
  const h = H - 2 * t;
  const lv = w / n;
  const motion = leafMotion(v);
  const marks = leafMarks(v);
  return (
    <group position={[0, H / 2, 0]}>
      {Array.from({ length: n }, (_, i) => {
        const { hingeLeft, fixed } = motion[i];
        const cx = -w / 2 + i * lv + lv / 2;
        if (fixed)
          return (
            <group key={i} position={[cx, 0, 0]}>
              <LeafBody w={lv - 0.004} h={h - 0.004} v={v} infill={v.infill} mark={marks[i]} />
            </group>
          );
        return <CasementLeaf key={i} hingeLeft={hingeLeft} mark={marks[i]} px={cx} lv={lv - 0.004} h={h - 0.004} v={v} mode={mode} amount={amounts[i] ?? 0} onToggle={bind(i, v.opening === "soufflet" ? "y" : "x", v.opening === "soufflet" ? 1 : hingeLeft ? -1 : 1)} />;
      })}
      {n >= 2 && v.battement && Array.from({ length: Math.floor(n / 2) }, (_, k) => <Bar key={k} element="el.battement" size={[0.03, h, 0.026]} position={[-w / 2 + (2 * k + 1) * lv, 0, -0.018]} />)}
    </group>
  );
}

// ---------- Naco : lames de verre qui basculent ----------
// Comme celui qu'on fabrique à Madagascar : cadre en profilé, lames de verre tenues à chaque bout par un porte-lame blanc en nylon, tringle blanche
// à droite (une rotule par lame) et manivelle plate à œillet qui sort du cadre.
const NYLON = "#f2f2ee";
function Louvre({ W, H, t, amount, onToggle }: { W: number; H: number; t: number; amount: number; onToggle: Grab }) {
  const { hex } = useScene();
  const slats = useRef<THREE.Group>(null);
  const crank = useRef<THREE.Group>(null);
  const k = nacoBlades(H * 1000);
  const h = H - 2 * t;
  const w = W - 2 * t - 0.07;
  const pitch = h / k;
  // les lames basculent ; la manivelle se lève de fermé à ouvert
  useSpring(
    amount,
    (x) => {
      slats.current?.children.forEach((c) => (c.rotation.x = x * 1.0));
      if (crank.current) crank.current.rotation.z = x * 0.7;
    },
    6,
  );
  const nylon = <meshStandardMaterial color={NYLON} roughness={0.55} metalness={0.05} />;
  const rx = W / 2 - t - 0.02; // axe du montant de droite : la tringle et la manivelle y sont fixées
  return (
    <group position={[0, H / 2, 0]} onPointerDown={onToggle} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
      <group ref={slats}>
        {Array.from({ length: k }, (_, i) => (
          <group key={i} position={[0, -h / 2 + pitch * (i + 0.5), 0]}>
            <Pane w={w} h={Math.min(0.11, pitch * 1.08)} thick={0.005} />
            {/* porte-lames : une pince blanche à chaque bout de la lame */}
            {[-1, 1].map((side) => (
              <RoundedBox key={side} args={[0.026, Math.min(0.07, pitch * 0.7), 0.022]} radius={0.006} smoothness={2} position={[side * (w / 2 + 0.006), 0, 0.004]} castShadow>{nylon}</RoundedBox>
            ))}
          </group>
        ))}
      </group>
      {/* tringle blanche et ses rotules, le long du montant de droite */}
      <mesh position={[rx, 0, 0.034]}><boxGeometry args={[0.012, h - 0.02, 0.006]} />{nylon}</mesh>
      {Array.from({ length: k }, (_, i) => (
        <mesh key={i} position={[rx, -h / 2 + pitch * (i + 0.5), 0.04]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.007, 0.007, 0.008, 12]} />{nylon}</mesh>
      ))}
      {/* manivelle : bras plat dans le ton du profilé, terminé par un œillet, vers l'extérieur du cadre */}
      <group position={[rx, -h / 2 + pitch * 1.6, 0.085]}>
        <group ref={crank}>
          <mesh position={[0.065, 0, 0]} castShadow><boxGeometry args={[0.13, 0.014, 0.005]} /><meshStandardMaterial color={hex} roughness={0.45} metalness={0.2} /></mesh>
          <mesh position={[0.15, 0, 0]} castShadow scale={[1.25, 1, 1]}><torusGeometry args={[0.017, 0.005, 10, 24]} /><meshStandardMaterial color={hex} roughness={0.45} metalness={0.2} /></mesh>
        </group>
      </group>
    </group>
  );
}

// ---------- Volets : roulant et rideau métallique ----------
function Shutter({ v, W, H, amount, onToggle }: { v: Viewable; W: number; H: number; amount: number; onToggle: Grab }) {
  const { highlight } = useScene();
  const rideau = v.shutter === "rideau";
  const pitch = rideau ? 0.07 : 0.037;
  const boxH = 0.2;
  const barH = 0.05; // lame finale
  const depth = rideau ? 0.016 : 0.014;
  const count = Math.ceil((H - boxH - barH) / pitch) + 1;
  const slats = useRef<THREE.Group>(null);
  const last = useRef<THREE.Group>(null);
  const el = rideau ? "el.slatR" : "el.slat";
  // le tablier entier suit la lame finale ; les lames entrées dans le caisson disparaissent (la dernière, à moitié dedans, est cachée par le coffre)
  useSpring(amount, (x) => {
    const unrolled = (H - boxH) * (1 - x);
    const y = H - boxH - unrolled + barH / 2;
    slats.current?.position.setY(y);
    slats.current?.children.forEach((c, i) => (c.visible = barH + i * pitch < unrolled));
    last.current?.position.setY(y);
  }, 4.5);
  const hl = highlight === el;
  const steel = <meshStandardMaterial color="#7d848d" metalness={0.7} roughness={0.35} />;
  const gl = H - boxH; // hauteur des coulisses
  const channel = (x: number, sign: 1 | -1) => (
    <group key={x} position={[x, gl / 2, 0]}>
      {/* coulisse en U : fond et deux ailes, dans le ton du profilé */}
      <Bar element="el.guide" size={[0.05, gl, 0.012]} position={[0, 0, -0.024]} />
      <Bar element="el.guide" size={[0.01, gl, 0.06]} position={[sign * 0.02, 0, 0]} />
      <Bar element="el.guide" size={[0.01, gl, 0.06]} position={[-sign * 0.02, 0, 0]} />
    </group>
  );
  return (
    <group onPointerDown={onToggle} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
      {/* coffre en saillie au-dessus de la baie, avec sa trappe de visite */}
      <Bar element="el.box" size={[W + 0.04, boxH, 0.22]} position={[0, H - boxH / 2, 0.01]} />
      <mesh position={[0, H - boxH / 2, 0.123]}><boxGeometry args={[W - 0.1, 0.004, 0.002]} /><meshStandardMaterial color="#14161a" transparent opacity={0.5} /></mesh>
      {rideau && (
        <mesh position={[0, H - boxH / 2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, W - 0.02, 24]} />
          <meshStandardMaterial color="#8d949e" metalness={0.7} roughness={0.35} emissive={highlight === "el.shaft" ? "#ff6a00" : "#000"} emissiveIntensity={highlight === "el.shaft" ? 0.9 : 0} />
        </mesh>
      )}
      {channel(-W / 2 + 0.025, 1)}
      {channel(W / 2 - 0.025, -1)}
      <group ref={slats}>
        {Array.from({ length: count }, (_, i) => (
          // lames jointives (léger recouvrement) ; rayon sous la demi-épaisseur, sinon RoundedBox se déforme
          <RoundedBox key={i} args={[W - 0.08, pitch * 1.02, depth]} radius={depth * 0.4} smoothness={3} position={[0, barH / 2 + (i + 0.5) * pitch, 0]} castShadow>
            <ProfileMat soft={0.9} hl={hl} />
          </RoundedBox>
        ))}
      </group>
      {/* lame finale plus haute, avec ses butées en caoutchouc */}
      <group ref={last}>
        <RoundedBox args={[W - 0.06, barH, 0.03]} radius={0.01} smoothness={3} castShadow><ProfileMat soft={0.9} /></RoundedBox>
        {[-1, 1].map((k) => <mesh key={k} position={[k * (W / 2 - 0.05), 0.0, 0.02]}><boxGeometry args={[0.04, 0.03, 0.01]} /><meshStandardMaterial color="#15171a" roughness={0.9} /></mesh>)}
      </group>
      {v.control === "motorise" && (
        <mesh position={[W / 2 + 0.04, H - boxH / 2, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.05, 0.05, 0.08, 20]} />
          {steel}
        </mesh>
      )}
    </group>
  );
}

// ---------- Garde-corps et cloison (fixes) ----------
function Guard({ v, W, H }: { v: Viewable; W: number; H: number }) {
  const spans = Math.max(1, Math.ceil(W / 1.2));
  const post = 0.05;
  const rail = 0.05;
  const nb = Math.max(4, Math.min(80, Math.ceil(W / 0.12)));
  return (
    <group>
      <Bar element="el.railTop" size={[W, rail, 0.05]} position={[0, H - rail / 2, 0]} />
      <Bar element="el.railBottom" size={[W, rail, 0.05]} position={[0, rail / 2, 0]} />
      {Array.from({ length: spans + 1 }, (_, i) => <Bar key={i} element="el.post" size={[post, H, post]} position={[-W / 2 + post / 2 + ((W - post) * i) / spans, H / 2, 0]} />)}
      {v.guard === "barreaudage"
        ? Array.from({ length: nb }, (_, i) => <Bar key={i} element="el.bar" size={[0.014, H - 2 * rail, 0.014]} position={[-W / 2 + post + ((W - 2 * post) * (i + 0.5)) / nb, H / 2, 0]} />)
        : Array.from({ length: spans }, (_, i) => <Pane key={i} w={(W - post) / spans - post - 0.02} h={H - 2 * rail - 0.05} position={[-W / 2 + post / 2 + ((W - post) * (i + 0.5)) / spans, H / 2, 0]} thick={0.012} />)}
    </group>
  );
}

function Partition({ v, W, H, t }: { v: Viewable; W: number; H: number; t: number }) {
  const n = v.leaves;
  const w = W - 2 * t;
  const m = 0.04;
  const pw = (w - (n - 1) * m) / n;
  return (
    <group>
      <Dormant W={W} H={H} t={t} depth={0.07} />
      {Array.from({ length: n }, (_, i) => (
        <group key={i} position={[-w / 2 + pw / 2 + i * (pw + m), H / 2, 0]}>
          <Pane w={pw} h={H - 2 * t} />
          <Tag text={`P${i + 1}`} y={(H - 2 * t) * 0.22} />
        </group>
      ))}
      {Array.from({ length: n - 1 }, (_, i) => <Bar key={i} element="el.mullion" size={[m, H - 2 * t, 0.05]} position={[-w / 2 + (i + 1) * pw + i * m + m / 2, H / 2, 0]} />)}
    </group>
  );
}

// Mur-rideau, tel qu'on le voit sur une villa : VEC = façade tout verre, la grille alu reste derrière (côté intérieur), joints silicone noirs entre les verres ;
// capot = grille visible dehors (capots en saillie). Trames à leurs vraies cotes ; un ouvrant à soufflet est montré entrouvert (pivot en haut, bas vers l'extérieur).
// Soufflet de mur-rideau : pivote sur son arête haute, le bas part vers l'extérieur ; clic ou glisser vertical comme un soufflet de fenêtre.
function CwVent({ position, amount, onToggle, children }: { position: [number, number, number]; amount: number; onToggle: Grab; children: ReactNode }) {
  const tilt = useRef<THREE.Group>(null);
  useSpring(amount, (x) => tilt.current && (tilt.current.rotation.x = -x * 0.62), 6.5);
  return <group ref={tilt} position={position} onPointerDown={onToggle} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>{children}</group>;
}

function CurtainWall({ v, W, H, amounts, bind }: { v: Viewable; W: number; H: number; amounts: number[]; bind: Bind }) {
  const g = cwGrid(v);
  const vec = g.system === "vec";
  const m = 0.05;
  const xs = g.cols.reduce<number[]>((a, w) => [...a, a[a.length - 1] + w / 1000], [-W / 2]); // abscisses des axes de montants
  const ys = g.rows.reduce<number[]>((a, h) => [...a, a[a.length - 1] - h / 1000], [H]); // hauteurs des axes de traverses, de haut en bas
  const zGrid = vec ? -0.09 : 0; // VEC : grille en retrait, derrière le verre
  const zGlass = vec ? 0.006 : 0.03;
  const joint = <meshStandardMaterial color="#3b3f45" roughness={0.55} metalness={0} />; // silicone gris foncé : de loin, un trait fin entre les verres
  return (
    <group>
      {xs.map((x, i) => <Bar key={`m${i}`} element="el.cwMullion" size={[m, H, 0.15]} position={[Math.min(W / 2 - m / 2, Math.max(-W / 2 + m / 2, x)), H / 2, zGrid]} />)}
      {ys.flatMap((y, r) => g.cols.map((_, c) => <Bar key={`t${r}-${c}`} element="el.cwTransom" size={[xs[c + 1] - xs[c] - m, m, 0.13]} position={[(xs[c] + xs[c + 1]) / 2, Math.min(H - m / 2, Math.max(m / 2, y)), zGrid]} />))}
      {!vec && xs.map((x, i) => <Bar key={`c${i}`} element="el.cwCover" size={[m, H, 0.025]} position={[Math.min(W / 2 - m / 2, Math.max(-W / 2 + m / 2, x)), H / 2, 0.07]} />)}
      {!vec && ys.flatMap((y, r) => g.cols.map((_, c) => <Bar key={`h${r}-${c}`} element="el.cwCover" size={[xs[c + 1] - xs[c] - m, m, 0.025]} position={[(xs[c] + xs[c + 1]) / 2, Math.min(H - m / 2, Math.max(m / 2, y)), 0.07]} />))}
      {/* VEC : cordons de silicone noirs dans les joints entre verres et en rive */}
      {vec && xs.map((x, i) => <mesh key={`jv${i}`} position={[Math.min(W / 2 - 0.007, Math.max(-W / 2 + 0.007, x)), H / 2, 0.004]}><boxGeometry args={[0.014, H, 0.012]} />{joint}</mesh>)}
      {vec && ys.map((y, r) => <mesh key={`jh${r}`} position={[0, Math.min(H - 0.007, Math.max(0.007, y)), 0.004]}><boxGeometry args={[W, 0.014, 0.012]} />{joint}</mesh>)}
      {g.cells.map((c, k) => {
        const gap = vec ? 0.014 : m;
        const w = xs[c.c + 1] - xs[c.c] - gap;
        const h = ys[c.r] - ys[c.r + 1] - gap;
        const cx = (xs[c.c] + xs[c.c + 1]) / 2;
        const top = ys[c.r] - gap / 2;
        return (
          // pivot sur l'arête haute : le soufflet bascule vers l'extérieur
          !c.vent ? <Pane key={k} w={w} h={h} position={[cx, top - h / 2, zGlass]} /> : (
          <CwVent key={k} position={[cx, top, zGlass]} amount={amounts[k] ?? 0} onToggle={bind(k, "y", 1)}>
            <Pane w={w} h={h} position={[0, -h / 2, 0]} />
            <Bar element="el.cwVent" size={[w, 0.03, 0.04]} position={[0, -0.015, -0.03]} />
            <Bar element="el.cwVent" size={[w, 0.03, 0.04]} position={[0, -h + 0.015, -0.03]} />
            <Bar element="el.cwVent" size={[0.03, h, 0.04]} position={[-w / 2 + 0.015, -h / 2, -0.03]} />
            <Bar element="el.cwVent" size={[0.03, h, 0.04]} position={[w / 2 - 0.015, -h / 2, -0.03]} />
          </CwVent>
          )
        );
      })}
    </group>
  );
}

// Rapport largeur / hauteur de la vue : un téléphone en portrait voit peu de largeur, le recul permis grandit d'autant.
function Aspect({ onChange }: { onChange: (a: number) => void }) {
  const a = useThree((s) => s.size.width / Math.max(1, s.size.height));
  useEffect(() => onChange(a), [a, onChange]);
  return null;
}

// ---------- Options : grille de sécurité et moustiquaire ----------
function Extras({ v, W, H, t }: { v: Viewable; W: number; H: number; t: number }) {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const x = c.getContext("2d")!;
    x.strokeStyle = "rgba(20,24,32,.55)";
    x.lineWidth = 1;
    x.strokeRect(0, 0, 16, 16);
    const tx = new THREE.CanvasTexture(c);
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(((W - 2 * t) * 1000) / 4, ((H - 2 * t) * 1000) / 4);
    return tx;
  }, [W, H, t]);
  const w = W - 2 * t;
  const h = H - 2 * t;
  const nb = Math.max(3, Math.round(w / 0.14));
  return (
    <group position={[0, H / 2, 0.05]}>
      {v.extras.includes("moustiquaire") && tex && (
        <mesh>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={tex} transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
      {v.extras.includes("grille") && (
        <>
          {Array.from({ length: nb - 1 }, (_, i) => (
            <mesh key={i} position={[-w / 2 + ((i + 1) * w) / nb, 0, 0.02]}>
              <cylinderGeometry args={[0.008, 0.008, h, 8]} />
              <meshStandardMaterial color="#20242b" metalness={0.7} roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[0, 0, 0.02]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.008, 0.008, w, 8]} />
            <meshStandardMaterial color="#20242b" metalness={0.7} roughness={0.35} />
          </mesh>
        </>
      )}
    </group>
  );
}

// ---------- Décor (photos de démonstration) : mur, sol, fond de pièce ----------
// ---------- Cotes : la largeur et la hauteur réelles, suivent la vue ----------
function Dimensions({ W, H, leaves }: { W: number; H: number; leaves: number }) {
  const y = -0.1;
  const x = -W / 2 - 0.12;
  const col = "#64748b";
  const h = 0.04 + 0.05 * Math.max(W, H);
  return (
    <group>
      <DLine points={[[-W / 2, y, 0.05], [W / 2, y, 0.05]]} color={col} lineWidth={1} />
      <DLine points={[[x, 0, 0.05], [x, H, 0.05]]} color={col} lineWidth={1} />
      <Label text={`${Math.round(W * 1000)} mm${leaves > 1 ? ` · ${leaves} × ${Math.round((W * 1000) / leaves)}` : ""}`} position={[0, y - h, 0.05]} h={h} />
      <Label text={`${Math.round(H * 1000)}`} position={[x, H / 2, 0.05]} h={h} /> {/* centrée sur la cote : une étiquette plus large sortirait du cadre */}
    </group>
  );
}

// ---------- Interaction ----------
// Un geste sur une partie mobile : un simple clic la bascule (ouverte/fermée), un glisser l'ouvre ou la ferme progressivement. axis : sens du glisser, sign : sens qui ouvre.
type Grab = (e: ThreeEvent<PointerEvent>) => void;
type Bind = (i: number, axis: "x" | "y", sign: number) => Grab;
// Survol d'une partie mobile : la vue le sait par un événement (le curseur de la vue dépend aussi du mode et du glisser en cours).
const pointer = (on: boolean) => () => {
  window.dispatchEvent(new CustomEvent("alumg-3d-hover", { detail: on }));
};

// Éclairage d'intérieur généré en local (aucun fichier téléchargé) pour de beaux reflets métalliques et dans le verre.
function Env() {
  const gl = useThree((s) => s.gl);
  const env = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    return tex;
  }, [gl]);
  return <primitive object={env} attach="environment" />;
}

// Environnement extérieur pour les reflets du vitrage : ciel dégradé, sol, immeubles en face. Un verre réfléchissant (antélio bleu) montre la rue, comme sur un vrai chantier.
function OutdoorEnv() {
  const gl = useThree((s) => s.gl);
  const env = useMemo(() => {
    const sc = new THREE.Scene();
    sc.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(60, 32, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader: "varying vec3 p; void main(){ float h = p.y; vec3 top = vec3(0.16, 0.4, 0.92); vec3 hor = vec3(0.86, 0.92, 1.0); vec3 gnd = vec3(0.45, 0.4, 0.34); vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor * 0.7, gnd, min(1.0, -h * 3.0)); gl_FragColor = vec4(c, 1.0); }",
        }),
      ),
    );
    // façades en face de l'ouvrage (côté +z) et un poteau : des formes nettes à refléter
    [[-14, 7, 26, 9, 14, "#d8d1c4"], [-3, 5, 28, 8, 10, "#bdb5a8"], [8, 8, 27, 10, 16, "#e4ded1"], [20, 4, 25, 7, 8, "#c9c1b3"], [2, 3, 20, 0.5, 6, "#3a3d42"]].forEach(([x, y, z, w, h, c]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w as number, h as number, 4), new THREE.MeshBasicMaterial({ color: c as string }));
      m.position.set(x as number, y as number, z as number);
      sc.add(m);
    });
    const pm = new THREE.PMREMGenerator(gl);
    const tex = pm.fromScene(sc, 0.01).texture;
    pm.dispose();
    return tex;
  }, [gl]);
  return <primitive object={env} attach="environment" />;
}

// Reflets tirés de la photo de bord de mer du décor (son horizon est à mi-hauteur, comme une vue panoramique) : le vitrage et l'aluminium reflètent ciel, palmiers et mer.
function PhotoEnv() {
  const gl = useThree((s) => s.gl);
  const photo = useTexture("/3d/plage.webp");
  const env = useMemo(() => {
    const t = photo.clone(); // la photo sert aussi de fond (plan) : sa copie seule passe en projection panoramique
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(gl);
    const out = pm.fromEquirectangular(t).texture;
    pm.dispose();
    return out;
  }, [gl, photo]);
  return <primitive object={env} attach="environment" />;
}

// Couleurs de mur courantes (crépi, peinture) pour voir l'ouvrage posé sur le mur du client ; le choix libre reste possible. Le choix est gardé dans ce navigateur.
const WALLS = [["white", "#efe9df"], ["beige", "#d9c8b4"], ["grey", "#b5b5b3"], ["sand", "#d8c39a"], ["ochre", "#d9ae63"], ["terracotta", "#c4795f"], ["rose", "#d9a79b"], ["sage", "#a3b79e"], ["blue", "#97b4cc"], ["anthracite", "#4b4e53"]] as const;
const WALL_KEY = "alumg.wall";
const readWall = () => {
  try {
    const w = localStorage.getItem(WALL_KEY);
    return w && /^#[0-9a-f]{6}$/i.test(w) ? w : null;
  } catch {
    return null;
  }
};
function WallPicker({ value, onChange, inline = false }: { value: string; onChange: (hex: string) => void; inline?: boolean }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t("viewer.wall")} className={`flex items-center gap-2 ${inline ? `py-1 pl-1 pr-6 ${SCROLL_ROW}` : "flex-wrap"}`}>
      {!inline && <span className="text-sm text-muted">{t("viewer.wall")}</span>}
      {WALLS.map(([k, hex]) => (
        <button key={k} type="button" aria-pressed={value.toLowerCase() === hex} title={t(`wall.${k}`)} aria-label={t(`wall.${k}`)} onClick={() => onChange(hex)} className="size-8 shrink-0 rounded-full border border-line outline-none ring-offset-2 ring-offset-transparent focus-visible:ring-[1.5px] focus-visible:ring-primary/60 aria-pressed:ring-[1.5px] aria-pressed:ring-primary" style={{ background: hex }} />
      ))}
      <label className="flex min-h-8 cursor-pointer items-center gap-2 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("viewer.wallCustom")} className="size-5 cursor-pointer rounded border-0 bg-transparent p-0" />
        {t("viewer.wallCustom")}
      </label>
    </div>
  );
}

// Réglages de l'ouvrage depuis la vue 3D : ouverture, tailles standard d'un toucher, largeur et hauteur libres (validées à la sortie du champ ou avec Entrée), couleur du profilé.
export type Work = Partial<Pick<Line, "width" | "height" | "finish" | "opening" | "leaves">>;
function Size({ label, value, onCommit }: { label: string; value: number; onCommit: (mm: number) => void }) {
  const commit = (e: { currentTarget: HTMLInputElement }) => {
    const n = Math.round(Number(e.currentTarget.value));
    const mm = Number.isFinite(n) && n > 0 ? Math.min(6000, Math.max(200, n)) : value;
    e.currentTarget.value = String(mm);
    if (mm !== value) onCommit(mm);
  };
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">{label}</span>
      {/* non contrôlé, recréé quand la valeur change ailleurs : la saisie en cours (« 1 », « 12 »…) ne redessine pas l'ouvrage à chaque touche */}
      <input key={value} type="number" inputMode="numeric" min={200} max={6000} step={10} defaultValue={value} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="input !min-h-9 w-24 tabular-nums" />
    </label>
  );
}
const CHIP = "shrink-0 rounded-full border border-line font-medium tabular-nums hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary";
// téléphone : une rangée par réglage, qui défile au doigt sans barre visible ; le fondu à droite montre qu'il y a la suite
const SCROLL_ROW = "no-scrollbar flex-nowrap overflow-x-auto overscroll-x-contain [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]";
// openings : choix de l'ouverture (seulement quand le changement passe par patchLine, qui remet les vantaux en ordre) ; free : saisie libre des cotes.
// only : un seul groupe (onglet de la barre du plein écran).
function WorkPicker({ v, hide = [], onChange, compact, openings, free, only }: { v: Viewable; hide?: readonly FinishId[]; onChange: (p: Work) => void; compact: boolean; openings: boolean; free: boolean; only?: "opening" | "size" | "finish" }) {
  const { t } = useI18n();
  // comme l'éditeur : le naco est un type d'ouvrage à part, pas une ouverture de fenêtre ; un naco garde son seul choix
  const ops = openings && v.opening !== "jalousie" ? OPENINGS_BY_CATEGORY[v.category].filter((o) => o !== "jalousie" && (!HIDDEN_OPENINGS.includes(o) || o === v.opening)) : [];
  const std = standardSizes(v);
  const row = `flex items-center ${compact ? `gap-1.5 py-1 pl-1 pr-6 ${SCROLL_ROW}` : "flex-wrap gap-2"}`;
  const chip = `${CHIP} ${compact ? "min-h-8 px-2.5 text-[11px]" : "min-h-9 px-3 text-xs"}`;
  return (
    <div className={compact ? "space-y-1.5" : "space-y-2"}>
      {ops.length > 1 && (!only || only === "opening") && (
        <div role="group" aria-label={t("editor.opening")} className={row}>
          {!compact && <span className="text-sm text-muted">{t("editor.opening")}</span>}
          {ops.map((o) => (
            <button key={o} type="button" aria-pressed={v.opening === o} onClick={() => onChange({ opening: o })} className={chip}>
              {cap(t(`opening.${o}`))}
            </button>
          ))}
        </div>
      )}
      {std.length > 0 && (!only || only === "size") && (
        <div role="group" aria-label={t("editor.stdSizes")} className={row}>
          {!compact && <span className="text-sm text-muted">{t("editor.stdSizes")}</span>}
          {std.map((z) => (
            <button key={`${z.w}x${z.h}x${z.leaves ?? 0}`} type="button" aria-pressed={v.width === z.w && v.height === z.h && (!z.leaves || v.leaves === z.leaves)} onClick={() => onChange({ width: z.w, height: z.h, ...(z.leaves ? { leaves: z.leaves } : {}) })} className={chip}>
              {z.w / 10} × {z.h / 10} cm{z.leaves && z.leaves > 1 ? ` · ${z.leaves} ${t("editor.leavesWord")}` : ""}
            </button>
          ))}
        </div>
      )}
      {free && (!only || only === "size") && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Size label={t("editor.width")} value={v.width} onCommit={(width) => onChange({ width })} />
          <Size label={t("editor.height")} value={v.height} onCommit={(height) => onChange({ height })} />
        </div>
      )}
      {(!only || only === "finish") && <div role="group" aria-label={t("editor.finish")} className={row}>
        {!compact && <span className="text-sm text-muted">{t("editor.finish")}</span>}
        {FINISHES.filter((f) => f.id === v.finish || !hide.includes(f.id)).map((f) => (
          <button key={f.id} type="button" aria-pressed={v.finish === f.id} title={t(f.label)} aria-label={t(f.label)} onClick={() => onChange({ finish: f.id })} className="flex shrink-0 rounded-lg outline-none ring-offset-2 ring-offset-transparent focus-visible:ring-[1.5px] focus-visible:ring-primary/60 aria-pressed:ring-[1.5px] aria-pressed:ring-primary">
            <FinishSwatch id={f.id} size={compact ? 26 : 30} className="!rounded-lg" />
          </button>
        ))}
      </div>}
    </div>
  );
}

function RoomPicker({ value, onChange, inline = false }: { value: Room; onChange: (r: Room) => void; inline?: boolean }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t("viewer.room")} className={`flex items-center gap-2 ${inline ? `py-1 pl-1 pr-6 ${SCROLL_ROW}` : "flex-wrap"}`}>
      {!inline && <span className="text-sm text-muted">{t("viewer.room")}</span>}
      {(["living", "kitchen", "shower"] as const).map((r) => (
        <button key={r} type="button" aria-pressed={value === r} onClick={() => onChange(r)} className="min-h-8 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary">
          {t(`room.${r}`)}
        </button>
      ))}
    </div>
  );
}

const REDUCED = "(prefers-reduced-motion: reduce)";
const useReducedMotion = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCED);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );

function isMovable(v: Viewable) {
  if (v.category === "volet") return true;
  if (v.category === "mur-rideau") return !!v.cwVents?.length; // les soufflets s'ouvrent comme une fenêtre
  if (v.category !== "fenetre" && v.category !== "porte") return false;
  return v.opening !== "fixe" && (v.opening === "jalousie" || leafMotion(v).some((m) => !m.fixed));
}

// Quelles « parties mobiles » cliquables : un état d'ouverture (0 à 1) par vantail.
const countMovers = (v: Viewable) => (v.category === "mur-rideau" ? v.leaves * (v.rows ?? 1) : v.category === "volet" || v.opening === "jalousie" ? 1 : v.leaves); // mur-rideau : un état par trame

// Fond de la vue : toujours en contraste avec la couleur du profilé, quel que soit le thème de l'app
// (profilé sombre → fond clair ; profilé clair → fond sombre ; teinte moyenne → gris neutre).
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
export const backdropFor = (hex: string) => {
  const l = luminance(hex);
  return l < 0.12 ? "linear-gradient(180deg,#f4f4f5,#d4d4d8)" : l > 0.55 ? "linear-gradient(180deg,#52525b,#27272a)" : "linear-gradient(180deg,#e4e4e7,#a1a1aa)";
};

type Ctl = { reset: () => void; saveState: () => void; object: THREE.Camera; target: THREE.Vector3; update: () => void };
export type View = { az: number; el: number; dist?: number }; // azimut et élévation en degrés, distance relative

// dims : cotes et repères (F1, V1…) ; par défaut seulement hors décor, pour ne pas charger les rendus d'ambiance.
// `compact` : vue plus basse, sans choix du mur, de la pièce ni de la qualité, ni mode d'emploi (carte d'ouvrage en slides de l'application mobile).
// onChange : l'ouverture, la taille et la couleur réglées dans la vue modifient l'ouvrage ; sans onChange (devis verrouillé, vue du client), taille et couleur ne servent qu'à l'essai dans la vue.
// presets : tailles standard seulement, sans saisie libre (vitrine de l'accueil).
export default function Viewer3D({ line, highlight = null, stage: baseStage, bare = false, initialOpen = 0, view, dims, compact = false, height, onChange, hideFinishes, presets = false, workPicker = true as boolean | "finish" }: { line: Viewable; highlight?: string | null; stage?: Stage; bare?: boolean; initialOpen?: number; view?: View; dims?: boolean; compact?: boolean; height?: string; onChange?: (p: Work) => void; hideFinishes?: readonly FinishId[]; presets?: boolean; workPicker?: boolean | "finish" }) {
  const { t } = useI18n();
  // couleur du mur choisie (éditeur et vue du client seulement, pas les rendus d'ambiance) : mémorisée dans le navigateur
  const picker = !!baseStage && !!dims && !bare;
  const [wall, setWall] = useState<string | null>(() => (picker ? readWall() : null));
  const stage = useMemo(() => (baseStage && wall ? { ...baseStage, wall } : baseStage), [baseStage, wall]);
  const [roomPick, setRoomPick] = useState<Room | null>(null);
  const room: Room = roomPick ?? (line.opening === "jalousie" ? "shower" : "living"); // un naco s'ouvre d'abord sur une salle d'eau
  const chooseWall = (hex: string) => {
    setWall(hex);
    try {
      localStorage.setItem(WALL_KEY, hex);
    } catch {}
  };
  const [trial, setTrial] = useState<Work>({});
  const v = useMemo(() => (onChange ? line : { ...line, ...trial }), [line, trial, onChange]);
  const editWork = (p: Work) => (onChange ? onChange(p) : setTrial((x) => ({ ...x, ...p })));
  const n = countMovers(v);
  const [amounts, setAmounts] = useState<number[]>(() => Array(n).fill(initialOpen));
  const [mode, setMode] = useState<"turn" | "tilt">("turn");
  const reduced = useReducedMotion();
  const controls = useRef<Ctl | null>(null);
  const [quality, setQuality] = useState<Quality>(() => (typeof window === "undefined" ? "balanced" : readQuality())); // profil de rendu : choisi d'après l'appareil, puis par l'utilisateur
  const qs = QUALITY[quality];
  const [inside, setInside] = useState(false); // posé dans un mur : regarder depuis la pièce
  const indoor = !!baseStage && inside;
  // plein écran : l'élément entier (vue + réglages) passe en plein écran ; sans l'API (iPhone), il couvre la page
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [panel, setPanel] = useState(true); // barre du plein écran : rangée d'options dépliée
  const [tab, setTab] = useState<"opening" | "size" | "finish" | "wall" | "room" | "quality">("finish");
  const toggleFull = () => {
    if (full) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setFull(false);
    } else {
      root.current?.requestFullscreen?.()?.catch(() => {}); // refusé ou absent : la vue couvre quand même la page
      setFull(true);
    }
  };
  useEffect(() => {
    if (!full) return;
    const left = () => !document.fullscreenElement && setFull(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    // data-v3d-full : lève l'isolement des sections (globals.css), sinon la vue resterait sous la suite de la page sans l'API (iPhone)
    const html = document.documentElement; const was = html.style.overflow; html.style.overflow = "hidden"; html.dataset.v3dFull = "";
    document.addEventListener("fullscreenchange", left); document.addEventListener("keydown", key);
    return () => { html.style.overflow = was; delete html.dataset.v3dFull; document.removeEventListener("fullscreenchange", left); document.removeEventListener("keydown", key); };
  }, [full]);
  // boutons + et − : rapprochent ou éloignent la caméra du point visé (bornes de distance appliquées par la vue)
  const zoom = (k: number) => {
    const c = controls.current;
    if (!c) return;
    const o = c.object.position.clone().sub(c.target).multiplyScalar(k);
    c.object.position.copy(c.target).add(o);
    c.update();
  };
  const [rotating, setRotating] = useState(false); // clic droit ou Maj : la vue tourne au lieu de se déplacer
  const [hover, setHover] = useState(false);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setHover((e as CustomEvent<boolean>).detail);
    const up = () => setDrag(false);
    window.addEventListener("alumg-3d-hover", on);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("alumg-3d-hover", on);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  // la configuration change (autre nombre de vantaux…) : on repart fermé
  const sig = `${v.category}|${v.opening}|${v.leaves}|${v.shutter}|${v.direction}|${v.leafCfg?.join("")}|${v.rows}|${v.cwVents?.join(",")}`;
  const [lastSig, setLastSig] = useState(sig);
  if (sig !== lastSig) {
    setLastSig(sig);
    setAmounts(Array(n).fill(initialOpen));
  }

  const movable = isMovable(v);
  const motion = leafMotion(v);
  // coulissant : « Ouvrir » pousse les vantaux d'un seul côté (ceux qui vont à gauche, sinon à droite) ; tous ensemble, ils se croiseraient et la baie resterait fermée
  const toLeft = motion.some((m) => m.slide === -1);
  const mobileIdx = v.category === "mur-rideau" ? (v.cwVents ?? []) : v.category === "fenetre" || v.category === "porte" ? (v.opening === "jalousie" ? [0] : [...Array(n).keys()].filter((i) => !motion[i].fixed && (v.opening !== "coulissant" || motion[i].slide === (toLeft ? -1 : 1)))) : [0];
  const mean = mobileIdx.length ? mobileIdx.reduce((s, i) => s + (amounts[i] ?? 0), 0) / mobileIdx.length : 0;
  const setAll = (x: number) => setAmounts((a) => a.map((_, i) => (mobileIdx.includes(i) ? x : 0)));
  const amountsRef = useRef(amounts);
  useEffect(() => {
    amountsRef.current = amounts;
  }, [amounts]);
  const gesture = useRef<{ i: number; axis: "x" | "y"; sign: number; x0: number; y0: number; a0: number; moved: boolean } | null>(null);
  const [grab, setGrab] = useState<"x" | "y" | null>(null);
  const start = useCallback((i: number, axis: "x" | "y", sign: number, e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    gesture.current = { i, axis, sign, x0: e.nativeEvent.clientX, y0: e.nativeEvent.clientY, a0: amountsRef.current[i] ?? 0, moved: false };
    if (controls.current) (controls.current as unknown as { enabled: boolean }).enabled = false; // la vue ne bouge pas pendant qu'on manœuvre l'ouvrage
    setGrab(axis);
  }, []);
  const bind: Bind = (i, axis, sign) => (e) => start(i, axis, sign, e);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const g = gesture.current;
      if (!g) return;
      const d = (g.axis === "x" ? e.clientX - g.x0 : e.clientY - g.y0) * g.sign;
      if (Math.abs(d) > 4) g.moved = true;
      if (!g.moved) return;
      const a = Math.min(1, Math.max(0, g.a0 + d / 220)); // 220 px de glisser pour une course complète
      setAmounts((arr) => arr.map((x, j) => (j === g.i ? a : x)));
    };
    const up = () => {
      const g = gesture.current;
      if (!g) return;
      gesture.current = null;
      if (!g.moved) setAmounts((arr) => arr.map((x, j) => (j === g.i ? (x > 0.5 ? 0 : 1) : x)));
      if (controls.current) (controls.current as unknown as { enabled: boolean }).enabled = true;
      setGrab(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  const W = v.width / 1000;
  const H = v.height / 1000;
  const euro = v.range === "europeen";
  const tFrame = euro ? 0.065 : 0.05;
  const finishDef = FINISHES.find((f) => f.id === v.finish);
  const wood = useMemo(() => (finishDef?.group === "fauxbois" && typeof document !== "undefined" ? [woodTexture(finishDef.hex, false), woodTexture(finishDef.hex, true)] : null), [finishDef]);
  const ctx = useMemo<Ctx>(() => {
    const base = GLASS[v.glassType] ?? GLASS.clair;
    const tint = v.glassType === "clair" || v.glassType === "trempe" || v.glassType === "feuillete" ? "#f4fbff" : "#" + new THREE.Color(base.color).lerp(new THREE.Color("#ffffff"), 0.35).getHexString();
    return {
      quality: QUALITY[quality],
      tint,
      pattern: v.pattern,
      thickness: v.thickness,
      patTex: v.pattern !== "none" && typeof document !== "undefined" ? patternTexture(v.pattern) : null,
      hex: FINISHES.find((f) => f.id === v.finish)?.hex ?? "#f5f5f2",
      hw: hardwareColor(v.finish),
      hwMetal: hardwareColor(v.finish) === "#cdd2d8" ? 0.9 : 0.15, // acier brossé, ou laqué dans le ton du profilé
      mapH: wood?.[0] ?? null,
      mapV: wood?.[1] ?? null,
      ...(() => {
        // faux bois : film imprimé lisse, sans grain de surface
        if (finishDef?.group === "fauxbois" || !QUALITY[quality].fineDetail || typeof document === "undefined") return { normH: null, normV: null, normScale: 0 };
        const [normH, normV] = surfaceNormals(finishDef?.group === "anodise");
        return { normH, normV, normScale: finishDef?.group === "anodise" ? 0.35 : 0.18 };
      })(),
      metal: FINISHES.find((f) => f.id === v.finish)?.group === "anodise" ? 0.85 : 0.22, // laqué : mat ; anodisé : métal brillant
      rough: FINISHES.find((f) => f.id === v.finish)?.group === "anodise" ? 0.3 : 0.46,
      highlight,
      glass: v.pattern !== "none" ? { ...base, rough: 0.5, opacity: Math.min(0.9, base.opacity + 0.2) } : base,
      reduced,
      marks: !bare && !indoor && (dims ?? !stage), // repères V1, V2 : lus depuis l'extérieur seulement
      size: Math.max(v.width, v.height) / 1000,
    };
  }, [quality, v.finish, v.glassType, v.pattern, v.thickness, highlight, reduced, bare, stage, dims, indoor, v.width, v.height, wood, finishDef]);

  const [aspect, setAspect] = useState(1.6); // largeur / hauteur de la vue, lue dans le Canvas (Aspect)
  const dist = (Math.max(W, H) * 1.55 + 0.9) * (view?.dist ?? 1) * (bare || (stage && !dims) ? 1 : 1.12); // un peu de recul pour les cotes (plus dans un décor, pour voir aussi le mur)
  const sillY = stage?.sill ?? 0;
  // écran étroit (téléphone en portrait, plein écran) : peu de largeur visible, il faut reculer davantage pour voir l'ouvrage entier
  const fit = Math.min(3, Math.max(1, 1.4 / aspect));
  const roomD = roomDepth(dist * fit); // pièce assez profonde pour reculer, dedans, autant que dehors
  const cam: [number, number, number] = view
    ? [dist * Math.cos((view.el * Math.PI) / 180) * Math.sin((view.az * Math.PI) / 180), sillY + H / 2 + dist * Math.sin((view.el * Math.PI) / 180), dist * Math.cos((view.el * Math.PI) / 180) * Math.cos((view.az * Math.PI) / 180)]
    : [dist * 0.55, H * 0.55 + 0.4, dist];
  const open = mean > 0.5;
  // onglets de la barre du plein écran : seulement les réglages qui existent pour cet ouvrage
  const tabs = ([
    ["opening", t("editor.opening"), !!onChange && v.opening !== "jalousie" && OPENINGS_BY_CATEGORY[v.category].filter((o) => o !== "jalousie" && !HIDDEN_OPENINGS.includes(o)).length > 1],
    ["size", t("viewer.tabSize"), standardSizes(v).length > 0],
    ["finish", t("viewer.tabFinish"), true],
    ["wall", t("viewer.tabWall"), picker && !!stage],
    ["room", t("viewer.tabRoom"), picker && !!stage],
    ["quality", t("viewer.tabQuality"), true],
  ] as const).filter(([, , ok]) => ok).map(([k, label]) => [k, label] as const);
  // passer dedans ou dehors : la caméra fait le tour de l'ouvrage (même recul, côté opposé), la pièce limite le recul
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const o = c.object.position.clone().sub(c.target); // position relative au point visé, déplacé par le zoom vers le curseur
    c.object.position.set(c.target.x + o.x * (indoor ? 0.3 : 1), c.target.y + o.y, c.target.z + (indoor ? -1 : 1) * Math.abs(o.z)); // dedans : presque de face
    c.update();
  }, [indoor]);
  const target = useMemo<[number, number, number]>(() => [0, sillY + H / 2, 0], [sillY, H]);
  // recentrer : retour au point de vue de départ, du côté où l'on est (bouton, double-clic)
  const recenter = () => {
    const c = controls.current;
    if (!c) return;
    c.target.set(...target);
    c.object.position.set(cam[0] * (indoor ? 0.3 : 1), cam[1], indoor ? -cam[2] : cam[2]);
    c.update();
  };
  const shadowBox = Math.ceil((Math.max(W, H) + sillY + 1) * 4) / 4; // la lumière vise l'origine (pied du mur) : le cadre couvre l'ouvrage au-dessus

  let body: ReactNode;
  if (v.category === "volet") body = <Shutter v={v} W={W} H={H} amount={amounts[0] ?? 0} onToggle={bind(0, "y", -1)} />;
  else if (v.category === "garde-corps") body = <Guard v={v} W={W} H={H} />;
  else if (v.category === "cloison") body = <Partition v={v} W={W} H={H} t={tFrame} />;
  else if (v.category === "mur-rideau") body = <CurtainWall v={v} W={W} H={H} amounts={amounts} bind={bind} />;
  else {
    const frame = <Dormant W={W} H={H} t={tFrame} depth={euro ? 0.09 : 0.07} sliding={v.opening === "coulissant" ? v.leaves : 0} />;
    if (v.opening === "fixe") body = <>{frame}<group position={[0, H / 2, 0]}><Pane w={W - 2 * tFrame} h={H - 2 * tFrame} /><Tag text="F1" y={(H - 2 * tFrame) * 0.22} /></group></>;
    else if (v.opening === "jalousie") body = <>{frame}<Louvre W={W} H={H} t={tFrame} amount={amounts[0] ?? 0} onToggle={bind(0, "y", -1)} /></>;
    else if (v.opening === "coulissant") body = <>{frame}<Sliding v={v} W={W} H={H} t={tFrame} depth={euro ? 0.09 : 0.07} amounts={amounts} bind={bind} /></>;
    else body = <>{frame}<Casement v={v} W={W} H={H} t={tFrame} amounts={amounts} mode={mode} bind={bind} /></>;
    body = (
      <>
        {body}
        <Extras v={v} W={W} H={H} t={tFrame} />
      </>
    );
  }

  return (
    <div ref={root} className={full ? "fixed inset-0 z-[100] bg-black" : bare ? "h-full w-full" : "space-y-3"}>
      <div className={`relative overflow-hidden ${bare ? "h-full w-full" : full ? "" : "rounded-xl border border-line"}`} style={bare ? undefined : { height: full ? "100%" : height ?? (compact ? "min(240px, 30vh)" : 440), background: backdropFor(ctx.hex), cursor: grab ? (grab === "x" ? "ew-resize" : "ns-resize") : hover ? "pointer" : drag ? (rotating ? "grabbing" : "move") : "grab", touchAction: "none" }} onPointerDown={(e) => { setDrag(true); setRotating(e.button === 0 && !(e.shiftKey || e.ctrlKey || e.metaKey)); }} onContextMenu={(e) => e.preventDefault()} onDoubleClick={recenter}>
        {stage && !bare && (
          <div role="group" aria-label={t("viewer.title")} className="absolute left-2 top-2 z-10 flex rounded-full bg-black/45 p-0.5 text-xs font-semibold text-white backdrop-blur" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            {([false, true] as const).map((d) => (
              <button key={String(d)} type="button" aria-pressed={inside === d} onClick={() => setInside(d)} className="min-h-8 rounded-full px-3 transition-colors aria-pressed:bg-white aria-pressed:text-black">
                {t(d ? "viewer.inside" : "viewer.outside")}
              </button>
            ))}
          </div>
        )}
        {!bare && (
          <div className="absolute right-2 top-2 z-10 flex gap-1" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label={t("viewer.reset")} title={t("viewer.reset")} onClick={recenter} className="grid size-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/60"><LocateFixed size={16} aria-hidden /></button>
            {([[t("viewer.zoomOut"), Minus, 1.25], [t("viewer.zoomIn"), Plus, 0.8]] as const).map(([label, Icon, k]) => (
              <button key={label} type="button" aria-label={label} title={label} onClick={() => zoom(k)} className="grid size-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/60"><Icon size={16} aria-hidden /></button>
            ))}
            <button type="button" aria-label={t(full ? "viewer.exitFullscreen" : "viewer.fullscreen")} title={t(full ? "viewer.exitFullscreen" : "viewer.fullscreen")} aria-pressed={full} onClick={toggleFull} className="grid size-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/60">
              {full ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}
            </button>
          </div>
        )}
        {full && (
          <div data-theme="dark" className="v3d-dock absolute inset-x-3 bottom-3 z-20 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-[1.35rem] text-ink" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            {panel && (
              <div className="border-b border-white/10 px-2 py-1.5">
                {tab === "wall" && stage ? <WallPicker inline value={stage.wall} onChange={chooseWall} />
                  : tab === "room" ? <RoomPicker inline value={room} onChange={setRoomPick} />
                  : tab === "quality" ? (
                    <div role="radiogroup" aria-label={t("viewer.quality")} className={`flex items-center gap-2 py-1 pl-1 pr-6 ${SCROLL_ROW}`}>
                      {QUALITIES.map((k) => <button key={k} type="button" role="radio" aria-checked={quality === k} onClick={() => { setQuality(k); saveQuality(k); }} className="min-h-8 shrink-0 rounded-full border border-line px-3 text-xs font-medium hover:bg-surface-2 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-on-primary">{t(`viewer.q.${k}` as "viewer.q.eco")}</button>)}
                    </div>
                  ) : <WorkPicker v={v} hide={hideFinishes} onChange={editWork} compact openings={!!onChange} free={false} only={tab as "opening" | "size" | "finish"} />}
              </div>
            )}
            <div className="flex items-center gap-2 p-1.5">
              <div role="tablist" aria-label={t("viewer.settings")} className="no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto rounded-full bg-white/5 p-0.5">
                {tabs.map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={panel && tab === k} onClick={() => { setPanel(!(panel && tab === k)); setTab(k); }} className="min-h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold text-white/60 transition-colors hover:text-white aria-selected:bg-white aria-selected:text-black">{label}</button>
                ))}
              </div>
              {movable && (
                <div className="flex shrink-0 items-center gap-2 border-l border-white/10 pl-2">
                  <button type="button" className="btn-primary !min-h-8 !rounded-full !px-3 text-xs" aria-pressed={open} onClick={() => setAll(open ? 0 : 1)}>{open ? t("viewer.close") : t("viewer.open")}</button>
                  <input type="range" min={0} max={100} value={Math.round(mean * 100)} onChange={(e) => setAll(Number(e.target.value) / 100)} aria-label={t("viewer.openness")} className="hidden h-1.5 w-24 accent-[var(--primary)] sm:block" />
                  <span className="hidden w-9 text-right text-xs tabular-nums text-white/70 sm:block">{Math.round(mean * 100)} %</span>
                </div>
              )}
              <button type="button" aria-expanded={panel} aria-label={t(panel ? "nav.collapse" : "nav.expand")} onClick={() => setPanel((x) => !x)} className="grid size-8 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
                <ChevronDown size={16} aria-hidden className={`transition-transform ${panel ? "" : "rotate-180"}`} />
              </button>
            </div>
          </div>
        )}
        <Canvas shadows={qs.shadows ? "percentage" : false} scene={stage ? { environmentIntensity: 0.85 } : undefined} dpr={bare ? 1 : qs.dpr} frameloop="demand" camera={{ position: cam, fov: 32, near: 0.01, far: 80 }} aria-label={t("viewer.aria")} role="img" gl={{ antialias: true, preserveDrawingBuffer: bare, toneMapping: THREE.NeutralToneMapping }}>
          <SceneCtx.Provider value={ctx}>
            {stage ? <Optional fallback={<OutdoorEnv />}><PhotoEnv /></Optional> : <Env />}
            {/* lumière du ciel en haut, rebond du sol en bas : plus naturel qu'une ambiance uniforme */}
            {stage ? <hemisphereLight args={[stage.sky, stage.ground, 0.45]} /> : <ambientLight intensity={0.35} />}
            {/* cadre d'ombre ajusté à l'ouvrage : ombres nettes de près (recréée quand la taille change, la caméra d'ombre ne suit pas ses props) */}
            <directionalLight key={shadowBox} position={[3, 5, 4]} intensity={stage ? 1.6 : 1.4} castShadow={qs.shadows} shadow-mapSize={[qs.shadowMap, qs.shadowMap]} shadow-camera-left={-shadowBox} shadow-camera-right={shadowBox} shadow-camera-top={shadowBox} shadow-camera-bottom={-shadowBox} shadow-bias={-0.0002} shadow-normalBias={0.002} shadow-radius={3} />
            {stage && <Surroundings W={W} H={H} stage={stage} room={picker ? room : undefined} texture={qs.wallTexture} depth={roomD} />}
            <group position={[0, sillY, 0]}>{body}</group>
            {!bare && !indoor && (dims ?? !stage) && <Dimensions W={W} H={H} leaves={v.category === "fenetre" || v.category === "porte" || v.category === "cloison" || v.category === "mur-rideau" ? v.leaves : 1} />}
            {!stage && qs.contactShadows && <ContactShadows position={[0, 0, 0]} opacity={0.45} scale={Math.max(W, H) * 2.4} blur={2.4} far={Math.max(H, 1.5)} />}
            <Aspect onChange={setAspect} />
            <OrbitControls
              ref={(c) => {
                controls.current = c as unknown as Ctl | null;
                c?.saveState();
              }}
              makeDefault
              enablePan={!bare}
              screenSpacePanning
              enableDamping
              dampingFactor={0.08}
              target={target}
              minDistance={0.1}
              zoomToCursor // la molette ou le pincement rapprochent du point visé : on inspecte une poignée, un angle, un joint
              maxDistance={indoor ? roomD - 0.9 : dist * Math.max(2, fit * 1.3)} // assez de recul pour voir l'ouvrage entier dans son mur, jamais au point d'en faire un petit objet perdu ; dedans, la pièce limite le recul
              mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }} // clic gauche maintenu : la rotation suit le curseur ; Maj/Ctrl + glisser ou clic droit : déplacement
              touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
              // regard d'une personne debout : un peu d'en haut, jamais sous le sol ; posé dans un mur, on reste devant la façade
              minPolarAngle={Math.PI * 0.18}
              maxPolarAngle={Math.PI * 0.54}
              // dedans : bornes autour de l'arrière (min > max, OrbitControls passe par ±180°), sans sortir par les murs de côté
              minAzimuthAngle={indoor ? Math.PI * 0.75 : stage ? -Math.PI * 0.42 : -Infinity}
              maxAzimuthAngle={indoor ? -Math.PI * 0.75 : stage ? Math.PI * 0.42 : Infinity}
              // le point visé (déplacement, zoom vers le curseur) va où l'on veut dans la scène : terrasse, pièce, détail de l'ouvrage ; jamais hors du décor
              onChange={(e) => {
                const tg = (e?.target as unknown as Ctl | undefined)?.target;
                if (!tg) return;
                const [x, y0, y1, z0, z1] = !stage ? [W / 2 + 1, 0, H + 0.3, -1, 1] : indoor ? [Math.max(3.2, W / 2 + 1.5) - 0.6, 0.1, sillY + H + 0.3, -(roomD - 1), 0.2] : [W / 2 + 2.5, 0.05, sillY + H + 0.3, -0.4, 2.5];
                tg.set(THREE.MathUtils.clamp(tg.x, -x, x), THREE.MathUtils.clamp(tg.y, y0, y1), THREE.MathUtils.clamp(tg.z, z0, z1));
                // en reculant au-delà du point de départ, le point visé revient vers l'ouvrage : dézoomer le remet au centre au lieu de le laisser filer hors de l'écran
                const cam3 = (e?.target as unknown as Ctl).object.position;
                const back = THREE.MathUtils.clamp((cam3.distanceTo(tg) - dist) / dist, 0, 1);
                if (back > 0) tg.lerp(new THREE.Vector3(...target), back * 0.25);
                // dedans : la caméra reste dans la pièce (marge de 25 cm aux murs, au sol et au plafond)
                if (indoor && stage) {
                  const b = roomBox(W, H, sillY, roomD);
                  cam3.set(THREE.MathUtils.clamp(cam3.x, -b.halfW + 0.25, b.halfW - 0.25), THREE.MathUtils.clamp(cam3.y, 0.25, b.h - 0.25), THREE.MathUtils.clamp(cam3.z, b.back + 0.25, -0.55));
                }
              }}
            />
          </SceneCtx.Provider>
        </Canvas>
      </div>

      {/* réglages sous la vue ; en plein écran, la barre d'outils en bas de la vue les remplace */}
      {!full && <>
      {/* workPicker « finish » : seulement la couleur du profilé (démo du mur-rideau : pas de taille à régler) */}
      {!bare && workPicker && <WorkPicker v={v} hide={hideFinishes} onChange={editWork} compact={compact} openings={!!onChange} free={!presets} only={workPicker === "finish" ? "finish" : undefined} />}

      {picker && !compact && stage && (
        <div className="space-y-2">
          <WallPicker value={stage.wall} onChange={chooseWall} />
          <RoomPicker value={room} onChange={setRoomPick} />
        </div>
      )}

      {bare ? null : movable ? (
        <div className={`flex flex-wrap items-center ${compact ? "gap-x-3 gap-y-2" : "gap-x-4 gap-y-3"}`}>
          <button type="button" className={`btn-primary ${compact ? "!min-h-9 !px-4 text-sm" : ""}`} aria-pressed={open} onClick={() => setAll(open ? 0 : 1)}>
            {open ? t("viewer.close") : t("viewer.open")}
          </button>
          <label className={`flex flex-1 items-center gap-3 text-sm ${compact ? "min-w-36" : "min-w-48"}`}>
            <span className="shrink-0 text-muted">{t("viewer.openness")}</span>
            <input type="range" min={0} max={100} value={Math.round(mean * 100)} onChange={(e) => setAll(Number(e.target.value) / 100)} className="h-2 w-full accent-[var(--primary)]" />
            <span className="w-10 shrink-0 text-right tabular-nums">{Math.round(mean * 100)} %</span>
          </label>
          {v.opening === "oscillo" && (
            <div role="group" aria-label={t("viewer.mode")} className="flex gap-1 rounded-full border border-line p-0.5">
              {(["turn", "tilt"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-9 rounded-full px-3 text-sm font-medium ${mode === m ? "bg-primary text-on-primary" : "text-muted hover:text-ink"}`}>
                  {t(m === "turn" ? "viewer.turn" : "viewer.tilt")}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">{t("viewer.static")}</p>
      )}
      {!bare && !compact && (
        <div role="radiogroup" aria-label={t("viewer.quality")} className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">{t("viewer.quality")}</span>
          {QUALITIES.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={quality === k} onClick={() => { setQuality(k); saveQuality(k); }} className={`rounded-full px-3 py-1 font-medium ${quality === k ? "bg-primary text-on-primary" : "bg-surface-2 text-muted hover:text-ink"}`}>
              {t(`viewer.q.${k}` as "viewer.q.eco")}
            </button>
          ))}
        </div>
      )}
      {!bare && !compact && <p className="text-xs text-muted">{t("viewer.hint")}</p>}
      </>}
    </div>
  );
}
