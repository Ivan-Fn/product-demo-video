import type {CSSProperties, ReactNode} from 'react';
import {AbsoluteFill, Easing, useCurrentFrame} from 'remotion';
import {E, clamp01, mix, sp, tw, window01} from '../anim';
import {BODY, DISPLAY, FPS, MIN_TEXT, color, radius, shadow} from '../theme';

// The stage every scene stands on: background, card, caption bar, section tag, title card,
// highlight ring, inline marker, redaction pill and the whip-pan between two shots.

export const CSS = `
.film *{margin:0;padding:0;box-sizing:border-box}
.film{color:${color.ink};-webkit-font-smoothing:antialiased}
.abs{position:absolute}
.nw{white-space:nowrap}
.stage{position:absolute;inset:0;perspective:1600px;perspective-origin:50% 45%}
`;

const DOTS: [number, number, number, number, number][] = [
  [120, 140, 90, 8, 0.45],
  [1640, 90, 140, 14, 0.35],
  [1760, 640, 70, 6, 0.5],
  [60, 760, 160, 16, 0.3],
  [860, 930, 110, 12, 0.3],
  [1420, 960, 60, 6, 0.45],
  [420, 40, 60, 6, 0.4],
  [1180, 20, 80, 10, 0.35],
];

/** Light gradient with slowly drifting soft dots. `offset` (the scene's offset in the master) keeps the drift continuous across cuts. */
export const Background = ({offset = 0}: {offset?: number}) => {
  const frame = useCurrentFrame();
  const y = -0.9 * ((frame + offset * FPS) / FPS);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(900px 600px at 18% 12%,rgba(255,255,255,.22),rgba(255,255,255,0) 70%),radial-gradient(1100px 700px at 88% 92%,rgba(214,196,250,.55),rgba(214,196,250,0) 70%),linear-gradient(165deg,${color.bgTop} 0%,${color.bgMid} 50%,${color.bgBottom} 100%)`,
      }}
    >
      {DOTS.map(([left, top, size, blur, opacity], i) => (
        <div
          key={`${left}-${top}`}
          className="abs"
          style={{left, top, width: size, height: size, borderRadius: '50%', background: 'radial-gradient(circle,rgba(255,255,255,.9),rgba(190,205,255,0) 70%)', filter: `blur(${blur}px)`, opacity, transform: `translateY(${(y * (0.6 + (i % 3) * 0.3)).toFixed(2)}px)`}}
        />
      ))}
    </AbsoluteFill>
  );
};

/** White card that rises in as `p` goes from 0 to 1 (pass a spring or tween). */
export const Card = ({x, y, w, h, p = 1, children, style}: {x: number; y: number; w: number; h: number; p?: number; children?: ReactNode; style?: CSSProperties}) => {
  const q = clamp01(p);
  if (p <= 0.001) return null;
  return (
    <div
      className="abs"
      style={{left: x, top: y, width: w, height: h, borderRadius: radius.card, background: color.paper, boxShadow: shadow.card, opacity: clamp01(p * 1.6), transform: `translateY(${(1 - q) * 30}px) scale(${0.96 + 0.04 * q})`, ...style}}
    >
      {children}
    </div>
  );
};

/** One-line caption at the bottom centre. Keep it under about 70 characters. */
export const CaptionBar = ({t, text, on = 0.3, off = Infinity}: {t: number; text: string; on?: number; off?: number}) => {
  const p = window01(t, on, off, 0.5);
  if (p <= 0.001) return null;
  return (
    <div
      className="abs nw"
      style={{left: '50%', bottom: 46, padding: '14px 34px', borderRadius: 20, background: 'rgba(255,255,255,.94)', boxShadow: '0 14px 40px rgba(20,30,90,.20)', fontSize: 32, fontWeight: 600, color: color.ink, opacity: p, transform: `translateX(-50%) translateY(${12 * (1 - p)}px)`, zIndex: 60}}
    >
      {text}
    </div>
  );
};

/** Section tag at the top left, in the seller's own terms ("Detection", "Blast radius"). */
export const SectionTag = ({t, on = 0.1, off = Infinity, children, x = 56, y = 28}: {t: number; on?: number; off?: number; children: ReactNode; x?: number; y?: number}) => {
  const p = tw(t, on, 0.45, 0, 1, E.outStrong) * (1 - tw(t, off, 0.3, 0, 1, E.in));
  if (p <= 0.001) return null;
  return (
    <div className="abs nw" style={{left: x, top: y, padding: '10px 22px', borderRadius: 14, background: color.night, color: '#fff', fontSize: MIN_TEXT + 4, fontWeight: 600, boxShadow: '0 12px 30px rgba(10,20,80,.30)', opacity: p, transform: `translateY(${(1 - p) * 14}px)`, zIndex: 55}}>
      {children}
    </div>
  );
};

/**
 * Dark title card: a short blur-in that fades as the first shot of the part starts beneath
 * it. Keep `out` near 1.2 s: long title cards made earlier films feel slow.
 */
export const TitleCard = ({t, text, out = 1.2}: {t: number; text: string; out?: number}) => {
  const inP = tw(t, 0, 0.45, 0, 1, E.out);
  const o = tw(t, out, 0.35, 0, 1, E.in);
  if (o >= 1) return null;
  return (
    <div className="abs" style={{inset: 0, zIndex: 80, background: `radial-gradient(1200px 800px at 50% 50%, ${color.night} 0%, ${color.nightEdge} 75%)`, opacity: 1 - o}}>
      <div className="abs nw" style={{left: 0, right: 0, top: 500, textAlign: 'center', fontSize: DISPLAY + 12, fontWeight: 500, color: '#fff', letterSpacing: `${mix(0.06, 0.02, inP)}em`, opacity: inP, filter: `blur(${(14 * (1 - inP)).toFixed(2)}px)`}}>
        {text}
      </div>
    </div>
  );
};

/** Orange ring around a region, scaling in at `on` and fading at `off`. */
export const Ring = ({t, on, off = Infinity, x, y, w, h, r = 14}: {t: number; on: number; off?: number; x: number; y: number; w: number; h: number; r?: number}) => {
  const a = window01(t, on, off, 0.25, 0.25);
  if (a <= 0.001) return null;
  const s = 1.08 - 0.08 * tw(t, on, 0.35, 0, 1, E.outStrong);
  return <div className="abs" style={{left: x, top: y, width: w, height: h, borderRadius: r, border: `4px solid ${color.ring}`, boxShadow: '0 0 0 8px rgba(255,159,28,.2)', opacity: a, transform: `scale(${s})`, zIndex: 50, pointerEvents: 'none'}} />;
};

/** Inline highlighter: a marker sweeps behind the text from `on`. */
export const Mark = ({t, on, off = Infinity, children, tint = color.highlight}: {t: number; on: number; off?: number; children: ReactNode; tint?: string}) => {
  const p = tw(t, on, 0.45, 0, 1, E.outStrong) * (1 - tw(t, off, 0.3, 0, 1, E.in));
  return (
    <span style={{backgroundImage: `linear-gradient(${tint},${tint})`, backgroundRepeat: 'no-repeat', backgroundSize: `${(p * 100).toFixed(1)}% 100%`, borderRadius: 6, padding: '0 3px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone'}}>
      {children}
    </span>
  );
};

/** A removed value: a grey pill that says what was removed ("email removed"). Never leave the real value under a blur. */
export const Redact = ({label}: {label: string}) => (
  <span className="nw" style={{display: 'inline-block', padding: '0 12px', borderRadius: 8, background: '#dfe2ea', color: color.inkSoft, fontStyle: 'italic', fontSize: '0.85em', lineHeight: 1.5}}>
    {label}
  </span>
);

/** A coloured chip that pops in, e.g. "+ Payments Approver". */
export const Chip = ({t, on, children, tone = 'bad', size = BODY}: {t: number; on: number; children: ReactNode; tone?: 'bad' | 'good' | 'warn' | 'product'; size?: number}) => {
  const p = sp(t, on, {damping: 11, stiffness: 160, mass: 0.7});
  const bg = {bad: color.bad, good: color.good, warn: color.warn, product: color.product}[tone];
  return (
    <span className="nw" style={{display: 'inline-block', padding: '6px 16px', borderRadius: 12, background: bg, color: '#fff', fontSize: size, fontWeight: 700, boxShadow: shadow.chip, opacity: clamp01(p * 1.5), transform: `scale(${0.8 + 0.2 * Math.min(1, p)})`, transformOrigin: '0 50%'}}>
      {children}
    </span>
  );
};

const wease = Easing.inOut(Easing.poly(4));

/**
 * Whip-pan from one shot to the next inside a scene. Both shots move as one camera pan and a
 * horizontal blur follows the pan speed, so it peaks mid-whip. Use it to enter a scene from
 * the previous scene's last frame, so the cut never shows an empty stage.
 */
export const Whip = ({t, at, dur = 0.6, dist = 2100, id, from, to}: {t: number; at: number; dur?: number; dist?: number; id: string; from: ReactNode; to: ReactNode}) => {
  if (t < at) return <>{from}</>;
  if (t >= at + dur) return <>{to}</>;
  const p = (t - at) / dur;
  const e = wease(p);
  const d = 0.02;
  const pxPerFrame = ((wease(Math.min(1, p + d)) - wease(Math.max(0, p - d))) / (2 * d)) * (dist / (dur * FPS));
  const blur = Math.min(34, pxPerFrame * 0.09);
  const layer = (x: number, key: string, node: ReactNode) => (
    <div key={key} style={{position: 'absolute', inset: 0, transform: `translateX(${x.toFixed(1)}px)`, filter: blur > 0.3 ? `url(#${id}-${key})` : undefined}}>
      <svg width="0" height="0" style={{position: 'absolute'}} aria-hidden>
        <defs>
          <filter id={`${id}-${key}`} x="-20%" y="-5%" width="140%" height="110%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${blur.toFixed(2)} 0`} />
          </filter>
        </defs>
      </svg>
      {node}
    </div>
  );
  return (
    <>
      {layer(-e * dist, 'out', from)}
      {layer((1 - e) * dist, 'in', to)}
    </>
  );
};

/** Pushes a shot back (smaller, blurred, dimmer) while another card is in front of it. */
export const Behind = ({p, children}: {p: number; children: ReactNode}) => (
  <div className="abs" style={{inset: 0, transform: `scale(${1 - 0.05 * p})`, filter: p > 0.01 ? `blur(${(7 * p).toFixed(2)}px)` : undefined, opacity: 1 - 0.35 * p}}>
    {children}
  </div>
);
