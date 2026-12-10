import {E, POP, clamp01, mix, sp, tw} from '../anim';
import {BODY, MIN_TEXT, color} from '../theme';

// The product's reach graph: people, the agent, its logins, the roles they hold and the data
// those roles open. Nodes sit in columns, edges draw themselves in as nodes arrive, pulses
// travel a path to show "everyone who messages the agent borrows this login", and a node can
// sit greyed as "not reachable" until a change lights it red: the blast radius.
//
// Show the real graph the product draws, relabelled, rather than a two-box drawing. A viewer
// believes a reach claim when they watch the path light up through the actual nodes.

export type NodeTone = 'person' | 'agent' | 'login' | 'role' | 'data';

export type GNode = {
  id: string;
  col: number; // 0-based column, left to right
  row: number; // position in the column; fractions are fine (1.5 sits between rows 1 and 2)
  kind: string; // small caps label above the name, e.g. "AI AGENT"
  name: string;
  tone: NodeTone;
  at: number; // second the node appears
  /** Starts greyed as "not reachable" (from `at`) and lights red at `reach.at`: new reach. */
  reach?: {at: number; note?: string; hiddenUntil?: boolean};
  badge?: string; // small red badge once lit, e.g. "Restricted"
};

export type Pulse = {at: number; path: string[]; step?: number};
export type CameraKey = {at: number; dur?: number; scale: number; cx: number; cy: number};

const TONE: Record<NodeTone, {accent: string; icon: string; iconBg: string}> = {
  person: {accent: '#e1e5f0', icon: '#fff', iconBg: '#5f6b8a'},
  agent: {accent: color.product, icon: color.product, iconBg: color.productSoft},
  login: {accent: '#d9a23a', icon: '#8a5a00', iconBg: '#fbf0d9'},
  role: {accent: '#e1e5f0', icon: color.inkSoft, iconBg: '#eef0f5'},
  data: {accent: '#e1e5f0', icon: color.inkSoft, iconBg: '#eef0f5'},
};

type P = [number, number];
const curve = (a: P, b: P) => {
  const dx = (b[0] - a[0]) * 0.5;
  return {a, c1: [a[0] + dx, a[1]] as P, c2: [b[0] - dx, b[1]] as P, b};
};
type Curve = ReturnType<typeof curve>;
const at = (s: Curve, u: number): P => {
  const v = 1 - u;
  const f = (i: 0 | 1) => v * v * v * s.a[i] + 3 * v * v * u * s.c1[i] + 3 * v * u * u * s.c2[i] + u * u * u * s.b[i];
  return [f(0), f(1)];
};
const path = (s: Curve) => `M${s.a[0]},${s.a[1]} C${s.c1[0]},${s.c1[1]} ${s.c2[0]},${s.c2[1]} ${s.b[0]},${s.b[1]}`;

export const EntityGraph = ({
  t,
  nodes,
  edges,
  pulses = [],
  camera = [],
  width = 1640,
  height = 780,
  colX,
  colW = 300,
  rowH = 128,
  top = 70,
  nodeH = 96,
  litPaths = [],
}: {
  t: number;
  nodes: GNode[];
  edges: [string, string][];
  pulses?: Pulse[];
  camera?: CameraKey[];
  width?: number;
  height?: number;
  colX?: number[]; // left edge of each column; default spreads columns evenly
  colW?: number;
  rowH?: number;
  top?: number;
  nodeH?: number;
  /** Paths (node ids) whose edges turn red when the last node lights. */
  litPaths?: string[][];
}) => {
  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const gap = cols > 1 ? (width - 40 - colW) / (cols - 1) : 0;
  const xOf = (c: number) => colX?.[c] ?? 20 + c * gap;
  const box = Object.fromEntries(nodes.map((n) => [n.id, {x: xOf(n.col), y: top + n.row * rowH, w: colW, h: nodeH}]));
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const edgeOf = (f: string, g: string) => curve([box[f].x + box[f].w, box[f].y + box[f].h / 2], [box[g].x, box[g].y + box[g].h / 2]);

  const lit = (id: string) => {
    const n = byId[id];
    return n?.reach ? tw(t, n.reach.at + 0.3, 0.5, 0, 1, E.out) : 0;
  };
  const visible = (id: string) => {
    const n = byId[id];
    if (!n) return 0;
    if (n.reach?.hiddenUntil) return sp(t, n.reach.at, POP);
    return sp(t, n.at, POP);
  };
  // An edge into a node with new reach draws when the reach arrives, not when the node appears.
  const edgeStart = (g: string) => {
    const n = byId[g];
    return n?.reach ? n.reach.at : n ? n.at - 0.2 : 0;
  };
  const redEdge = new Map<string, string>();
  for (const p of litPaths) {
    const end = p[p.length - 1];
    for (let k = 0; k < p.length - 1; k++) redEdge.set(`${p[k]}>${p[k + 1]}`, end);
  }

  // pulses: a dot runs along each edge of the path in turn, and each node glows as it is reached
  const dots: P[] = [];
  const glow: Record<string, number> = {};
  const bump = (k: string, v: number) => (glow[k] = Math.max(glow[k] ?? 0, clamp01(v)));
  for (const pl of pulses) {
    const step = pl.step ?? 0.45;
    pl.path.slice(0, -1).forEach((id, k) => {
      const s = pl.at + k * step;
      const u = (t - s) / step;
      if (u >= 0 && u <= 1) dots.push(at(edgeOf(id, pl.path[k + 1]), u));
      bump(pl.path[k + 1], 1 - Math.abs(t - (s + step)) / 0.4);
    });
    bump(pl.path[0], 1 - Math.abs(t - pl.at) / 0.4);
  }

  // camera: interpolate between keyframes (scale about a centre point)
  let cam = {scale: 1, cx: width / 2, cy: height / 2};
  for (const k of camera) {
    const p = tw(t, k.at, k.dur ?? 1.2, 0, 1, E.inOut);
    cam = {scale: mix(cam.scale, k.scale, p), cx: mix(cam.cx, k.cx, p), cy: mix(cam.cy, k.cy, p)};
  }
  // Keep the zoomed graph covering the frame: a centre near an edge would otherwise pull empty
  // space in. Zooming in still crops the far columns, so zoom toward what the narration names
  // and check the scene's stills.
  const clampT = (v: number, size: number) => (cam.scale >= 1 ? Math.min(0, Math.max(size - size * cam.scale, v)) : (size - size * cam.scale) / 2);
  const tx = clampT(width / 2 - cam.cx * cam.scale, width);
  const ty = clampT(height / 2 - cam.cy * cam.scale, height);

  return (
    <div className="abs" style={{left: 0, top: 0, width, height, overflow: 'hidden'}}>
      <div className="abs" style={{left: 0, top: 0, width, height, transformOrigin: '0 0', transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${cam.scale.toFixed(4)})`}}>
        <svg className="abs" style={{left: 0, top: 0}} width={width} height={height}>
          {edges.map(([f, g]) => {
            if (visible(f) < 0.01 || visible(g) < 0.01) return null;
            const p = tw(t, edgeStart(g), 0.5, 0, 1, E.inOut);
            if (p < 0.001) return null;
            const via = redEdge.get(`${f}>${g}`);
            const red = Math.max(lit(g), via ? lit(via) : 0);
            return <path key={f + g} d={path(edgeOf(f, g))} pathLength={1} fill="none" stroke={red > 0.3 ? '#d4584a' : '#8d9ac4'} strokeWidth={red > 0.3 ? 4 : 3} strokeDasharray="1 1" strokeDashoffset={1 - p} />;
          })}
          {dots.map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r={16} fill="rgba(255,176,32,.35)" />
              <circle cx={x} cy={y} r={8} fill={color.pulse} stroke="#fff" strokeWidth={2.5} />
            </g>
          ))}
        </svg>
        {nodes.map((n) => {
          const p = visible(n.id);
          if (p <= 0.001) return null;
          const b = box[n.id];
          const l = lit(n.id);
          const grey = !!n.reach && l < 0.5;
          const red = !!n.reach && l >= 0.5;
          const g = clamp01(glow[n.id] ?? 0);
          const tone = TONE[n.tone];
          return (
            <div
              key={n.id}
              className="abs"
              style={{
                left: b.x,
                top: b.y,
                width: b.w,
                height: b.h,
                borderRadius: 16,
                background: grey ? '#eef0f5' : '#fff',
                opacity: clamp01(p * 1.5) * (grey ? 0.85 : 1),
                transform: `translateY(${(1 - Math.min(1, p)) * 14}px) scale(${0.95 + 0.05 * Math.min(1, p)})`,
                boxShadow: grey
                  ? '0 0 0 2px #b9bfd2 inset'
                  : `0 8px 22px rgba(20,30,90,.12), 0 0 0 ${red ? 3 : 1.5}px ${red ? color.bad : tone.accent}, 0 0 ${(26 * g).toFixed(1)}px ${(5 * g).toFixed(1)}px rgba(255,176,32,${(0.8 * g).toFixed(3)})`,
                zIndex: 2,
              }}
            >
              <div className="abs" style={{left: 12, top: (b.h - 48) / 2, width: 48, height: 48, borderRadius: 12, background: tone.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: tone.icon, fontWeight: 700, fontSize: MIN_TEXT - 2}}>
                {n.tone === 'person' ? n.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase() : <ToneIcon tone={n.tone} />}
              </div>
              <div className="abs nw" style={{left: 72, top: 12, fontSize: 17, fontWeight: 700, letterSpacing: '.07em', color: grey ? '#7a8096' : red ? '#8f2416' : color.inkFaint}}>{n.kind}</div>
              <div className="abs" style={{left: 72, top: 36, right: 10, fontSize: n.name.length > 14 ? BODY - 5 : BODY - 2, fontWeight: 700, lineHeight: 1.15, color: grey ? '#6c7287' : color.ink, overflowWrap: 'anywhere'}}>{n.name}</div>
              {grey ? <div className="abs nw" style={{left: 0, right: 0, top: b.h + 8, textAlign: 'center', fontSize: 18, fontWeight: 700, color: '#4f5670'}}>{n.reach?.note ?? 'not reachable'}</div> : null}
              {red && n.badge ? <div className="abs nw" style={{right: 10, top: 9, fontSize: 16, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: color.badSoft, color: '#8f2416'}}>{n.badge}</div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const ToneIcon = ({tone}: {tone: NodeTone}) => {
  const s = {fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
  if (tone === 'agent')
    return (
      <svg width="32" height="32" viewBox="0 0 32 32">
        <rect x="6" y="9" width="20" height="16" rx="5" {...s} />
        <circle cx="12.5" cy="17" r="1.8" fill="currentColor" />
        <circle cx="19.5" cy="17" r="1.8" fill="currentColor" />
        <path d="M16 5 V9" {...s} />
      </svg>
    );
  if (tone === 'login')
    return (
      <svg width="32" height="32" viewBox="0 0 32 32">
        <circle cx="11" cy="16" r="5" {...s} />
        <path d="M16 16 H27 M23 16 V20 M27 16 V19" {...s} />
      </svg>
    );
  if (tone === 'role')
    return (
      <svg width="32" height="32" viewBox="0 0 32 32">
        <path d="M16 5 L25 9 V16 C25 21 21 25 16 27 C11 25 7 21 7 16 V9 Z" {...s} />
      </svg>
    );
  return (
    <svg width="32" height="32" viewBox="0 0 32 32">
      <ellipse cx="16" cy="9" rx="9" ry="3.5" {...s} />
      <path d="M7 9 V23 C7 25 11 26.5 16 26.5 C21 26.5 25 25 25 23 V9 M7 16 C7 18 11 19.5 16 19.5 C21 19.5 25 18 25 16" {...s} />
    </svg>
  );
};
