// Formules de débit écrites par le menuisier (« L - 45 », « (L + (N-1)*40) / N », « max(2, ceil(L / 600)) ») : lues par un petit analyseur,
// jamais par eval. Nombres, variables, + - * / ( ), et les fonctions min, max, round, ceil, floor, abs.
type Node = { n: number } | { v: string } | { op: "+" | "-" | "*" | "/"; a: Node; b: Node } | { neg: Node } | { fn: Fn; args: Node[] };
const FNS = { min: Math.min, max: Math.max, round: Math.round, ceil: Math.ceil, floor: Math.floor, abs: Math.abs } as const;
type Fn = keyof typeof FNS;
export const FORMULA_MAX = 160;

function parse(src: string): Node {
  const toks = src.match(/\d+(?:[.,]\d+)?|[A-Za-z_][A-Za-z0-9_]*|[-+*/(),]|\S/g) ?? [];
  let i = 0;
  const peek = () => toks[i];
  const take = (t?: string) => {
    const x = toks[i++];
    if (x === undefined || (t !== undefined && x !== t)) throw new Error(t ? `« ${t} » attendu` : "formule incomplète");
    return x;
  };
  const expr = (): Node => {
    let a = term();
    while (peek() === "+" || peek() === "-") a = { op: take() as "+" | "-", a, b: term() };
    return a;
  };
  const term = (): Node => {
    let a = unary();
    while (peek() === "*" || peek() === "/") a = { op: take() as "*" | "/", a, b: unary() };
    return a;
  };
  const unary = (): Node => (peek() === "-" ? (take(), { neg: unary() }) : peek() === "+" ? (take(), unary()) : atom());
  const atom = (): Node => {
    const t = take();
    if (/^\d/.test(t)) return { n: Number(t.replace(",", ".")) };
    if (t === "(") {
      const e = expr();
      take(")");
      return e;
    }
    if (/^[A-Za-z_]/.test(t)) {
      if (peek() !== "(") return { v: t };
      const fn = t.toLowerCase();
      if (!Object.hasOwn(FNS, fn)) throw new Error(`fonction inconnue : ${t}`);
      take("(");
      const args = [expr()];
      while (peek() === ",") {
        take();
        args.push(expr());
      }
      take(")");
      return { fn: fn as Fn, args };
    }
    throw new Error(`caractère inattendu : ${t}`);
  };
  if (!src.trim()) throw new Error("formule vide");
  if (src.length > FORMULA_MAX) throw new Error("formule trop longue");
  const root = expr();
  if (i < toks.length) throw new Error(`caractère inattendu : ${toks[i]}`);
  return root;
}

function run(n: Node, env: Record<string, number>): number {
  if ("n" in n) return n.n;
  if ("v" in n) {
    if (!Object.hasOwn(env, n.v)) throw new Error(`variable inconnue : ${n.v}`);
    return env[n.v];
  }
  if ("neg" in n) return -run(n.neg, env);
  if ("fn" in n) {
    const xs = n.args.map((x) => run(x, env));
    return n.fn === "min" ? Math.min(...xs) : n.fn === "max" ? Math.max(...xs) : FNS[n.fn](xs[0]);
  }
  const a = run(n.a, env), b = run(n.b, env);
  if (n.op === "/" && b === 0) throw new Error("division par zéro");
  return n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : a / b;
}

export function evaluate(src: string, env: Record<string, number>): number {
  const x = run(parse(src), env);
  if (!Number.isFinite(x)) throw new Error("résultat invalide");
  return x;
}

// Message d'erreur (null si la formule est correcte) ; essayée sur des cotes fictives pour trouver variables inconnues et divisions par zéro.
export function checkFormula(src: string, names: readonly string[]): string | null {
  try {
    evaluate(src, Object.fromEntries(names.map((k, j) => [k, 1000 + j * 7])));
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
