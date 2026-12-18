// Décor de l'accueil AluMg Devis : traits de dessin technique de menuiserie aluminium (coupe de profilé, élévation de coulissant, coupe d'onglet à 45°).
// Purement décoratif (aria-hidden, sans interaction) ; trait en currentColor : la couleur et l'opacité viennent de la classe du parent, thème clair ou sombre.
type P = { className?: string };
// pathLength 1 : la longueur du trait vaut 1, il se trace au défilement (.draw dans globals.css) ; pointillés à part, leur motif serait écrasé.
const line = { fill: "none", stroke: "currentColor", strokeWidth: 1, vectorEffect: "non-scaling-stroke", pathLength: 1 } as const;
const dashed = (strokeDasharray: string) => ({ ...line, pathLength: undefined, strokeDasharray });
const label = { fill: "currentColor", fontSize: 8, fontFamily: "ui-monospace, monospace", textAnchor: "middle" } as const;

// Cote : trait fin avec deux tirets d'extrémité et la valeur au milieu.
function Dim({ x1, y1, x2, y2, text, vertical = false }: { x1: number; y1: number; x2: number; y2: number; text: string; vertical?: boolean }) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const tick = vertical ? (y: number) => `M${x1 - 3} ${y}h6` : (x: number) => `M${x} ${y1 - 3}v6`;
  return (
    <g>
      <path {...line} d={`M${x1} ${y1}L${x2} ${y2}${vertical ? tick(y1) + tick(y2) : tick(x1) + tick(x2)}`} />
      <text {...label} x={mx + (vertical ? 9 : 0)} y={my - (vertical ? -3 : 3)} transform={vertical ? `rotate(-90 ${mx + 9} ${my})` : undefined}>{text}</text>
    </g>
  );
}

// Coupe d'un dormant de coulissant : chambres, barrette de rupture de pont thermique, rails, vis, cotes.
export function ProfileSection({ className }: P) {
  return (
    <svg viewBox="0 0 220 170" className={className} aria-hidden focusable="false">
      <path {...line} d="M20 40H60V28H72V40H128V28H140V40H180V120H150V132H138V120H62V132H50V120H20Z" />
      <path {...line} d="M30 50h50v25H30zM96 50h24v25H96zM130 50h40v25h-40zM30 85h140v25H30z" />
      <path {...dashed("2 2")} d="M84 46h8v70h-8z" />
      <circle {...line} cx="45" cy="62" r="3" />
      <circle {...line} cx="155" cy="62" r="3" />
      <Dim x1={20} y1={12} x2={180} y2={12} text="56" />
      <Dim x1={200} y1={28} x2={200} y2={132} text="72" vertical />
    </svg>
  );
}

// Élévation d'une fenêtre coulissante deux vantaux, avec le sens d'ouverture et les cotes.
export function SlidingElevation({ className }: P) {
  return (
    <svg viewBox="0 0 240 210" className={className} aria-hidden focusable="false">
      <path {...line} d="M20 20h180v150H20z" />
      <path {...line} d="M28 28h92v134H28zM104 32h88v126h-88z" />
      <path {...line} opacity=".6" d="M44 52l22-18M44 74l40-34M130 56l22-18M130 78l40-34" />
      <path {...line} d="M114 86v18M30 88v14" />
      <path {...line} d="M126 120h52m-6-4 6 4-6 4M76 120H40m6-4-6 4 6 4" />
      <Dim x1={20} y1={190} x2={200} y2={190} text="1200" />
      <Dim x1={220} y1={20} x2={220} y2={170} text="1500" vertical />
    </svg>
  );
}

// Assemblage d'angle : deux profilés coupés à 45°, avec l'arc de l'angle.
export function MiterCorner({ className }: P) {
  return (
    <svg viewBox="0 0 130 130" className={className} aria-hidden focusable="false">
      <path {...line} d="M10 10H120V34H34Z" />
      <path {...line} d="M10 10L34 34V120H10Z" />
      <path {...line} d="M16 16H114M16 16V114" opacity=".5" />
      <path {...dashed("2 2")} d="M10 10L60 60" />
      <path {...line} d="M60 34A40 40 0 0 1 50 50" />
      <text {...label} x={74} y={52}>45°</text>
    </svg>
  );
}

// Quadrillage de calque, effacé vers les bords : à poser en fond absolu d'une section.
export function BlueprintGrid({ className = "" }: P) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 ${className}`}
      style={{
        backgroundImage: "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
        backgroundSize: "32px 32px",
        maskImage: "radial-gradient(ellipse at 80% 0%, #000 0%, transparent 65%)",
        WebkitMaskImage: "radial-gradient(ellipse at 80% 0%, #000 0%, transparent 65%)",
      }}
    />
  );
}

// Élévation d'une fenêtre ouvrant à la française deux vantaux : triangles d'ouverture pointant vers les paumelles (convention des plans).
export function CasementElevation({ className }: P) {
  return (
    <svg viewBox="0 0 200 230" className={className} aria-hidden focusable="false">
      <path {...line} d="M20 20h160v180H20z" />
      <path {...line} d="M28 28h70v164H28zM102 28h70v164h-70z" />
      <path {...dashed("3 3")} d="M98 28L28 110l70 82M102 28l70 82-70 82" />
      <path {...line} d="M92 102v16M108 102v16" />
      <Dim x1={20} y1={216} x2={180} y2={216} text="1000" />
    </svg>
  );
}

// Naco (jalousie) : lames de verre inclinées dans leur cadre, vue de face et petite coupe à côté.
export function LouvreDetail({ className }: P) {
  const slats = [36, 58, 80, 102, 124, 146];
  return (
    <svg viewBox="0 0 200 190" className={className} aria-hidden focusable="false">
      <path {...line} d="M20 20h110v150H20z" />
      {slats.map((y) => <path key={y} {...line} d={`M28 ${y}h94v14H28z`} />)}
      {slats.map((y) => <path key={y} {...line} d={`M160 ${y + 2}l22 10`} />)}
      <path {...line} d="M154 24v142" opacity=".5" />
    </svg>
  );
}

// Volet roulant : coffre, lames enroulées, coulisses latérales.
export function ShutterDetail({ className }: P) {
  return (
    <svg viewBox="0 0 200 220" className={className} aria-hidden focusable="false">
      <path {...line} d="M20 20h160v36H20z" />
      <circle {...line} cx="100" cy="38" r="13" />
      <circle {...line} cx="100" cy="38" r="6" opacity=".6" />
      <path {...line} d="M26 56v150M174 56v150M20 206h160" />
      {[72, 88, 104, 120, 136, 152].map((y) => <path key={y} {...line} d={`M32 ${y}h136`} opacity={y > 130 ? 0.4 : 1} />)}
      <path {...line} d="M100 170v24m-4-6 4 6 4-6" />
    </svg>
  );
}

// Équerre d'assemblage percée, posée en biais.
export function CornerBracket({ className }: P) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden focusable="false">
      <g transform="rotate(-8 60 60)">
        <path {...line} d="M20 20h80v20H40v60H20z" />
        {[[30, 30], [60, 30], [85, 30], [30, 60], [30, 88]].map(([x, y]) => <circle key={`${x}-${y}`} {...line} cx={x} cy={y} r="3.5" />)}
      </g>
    </svg>
  );
}

// Repère de calage (cible) : aux coins d'un cadre, comme sur un tirage de plan.
export function Crosshair({ className }: P) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden focusable="false">
      <path {...line} d="M10 0v20M0 10h20" />
      <circle {...line} cx="10" cy="10" r="5" />
    </svg>
  );
}

