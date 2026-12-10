import type {ReactNode} from 'react';
import {E, SMOOTH, clamp01, sp, tw} from '../anim';
import {BODY, DISPLAY, HEADING, MIN_TEXT, color, shadow} from '../theme';
import {Card} from './Stage';
import {ProductMark} from './Screens';

// The before-and-after verdict card and the end card.

export type VerdictSide = {
  label: string; // "Console alone"
  verdict: string; // "Routine role change"
  detail: ReactNode; // one or two short lines
  tone: 'bad' | 'good' | 'neutral';
  at: number; // second this side appears
};

/**
 * Same input, two outcomes. The heading states the comparison in a few words ("Same change.
 * Two answers."). Quote a vendor's verdict exactly as recorded, and put a footnote such as
 * "Recorded runs" when the sides come from real runs.
 */
export const VerdictCard = ({t, on, heading, left, right, footnote, x = 100, y = 130, w = 1720, h = 790}: {t: number; on: number; heading: string; left: VerdictSide; right: VerdictSide; footnote?: string; x?: number; y?: number; w?: number; h?: number}) => {
  const p = sp(t, on, SMOOTH);
  const side = (s: VerdictSide, sx: number) => {
    const a = sp(t, s.at, SMOOTH);
    const bg = s.tone === 'good' ? color.goodSoft : s.tone === 'bad' ? color.badSoft : color.paperSoft;
    const fg = s.tone === 'good' ? color.good : s.tone === 'bad' ? color.bad : color.inkSoft;
    return (
      <div className="abs" style={{left: sx, top: 150, width: (w - 120) / 2, height: h - 150 - (footnote ? 90 : 50), borderRadius: 20, background: bg, opacity: clamp01(a * 1.5), transform: `translateY(${20 * (1 - Math.min(1, a))}px)`, padding: '36px 40px'}}>
        <div className="nw" style={{fontSize: MIN_TEXT + 6, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: color.inkFaint}}>{s.label}</div>
        <div style={{fontSize: HEADING + 18, fontWeight: 800, color: fg, marginTop: 22, lineHeight: 1.15}}>{s.verdict}</div>
        <div style={{fontSize: BODY + 10, lineHeight: 1.45, marginTop: 30, color: color.ink}}>{s.detail}</div>
      </div>
    );
  };
  return (
    <Card x={x} y={y} w={w} h={h} p={p} style={{boxShadow: shadow.lifted, zIndex: 30}}>
      <div className="abs nw" style={{left: 0, right: 0, top: 52, textAlign: 'center', fontSize: HEADING + 12, fontWeight: 700}}>{heading}</div>
      {side(left, 40)}
      {side(right, 40 + (w - 120) / 2 + 40)}
      {footnote ? <div className="abs nw" style={{left: 0, right: 0, bottom: 30, textAlign: 'center', fontSize: MIN_TEXT, color: color.inkFaint}}>{footnote}</div> : null}
    </Card>
  );
};

/**
 * End card: product, one line on what it does, up to three short lines, and the footnote
 * that the companies and people shown are fictitious. Hold it about 1.5 s after the voice ends.
 */
export const EndCard = ({t, on, product, tagline, lines = [], footnote}: {t: number; on: number; product: string; tagline: string; lines?: string[]; footnote: string}) => {
  const p = tw(t, on, 0.6, 0, 1, E.out);
  if (p <= 0.001) return null;
  return (
    <div className="abs" style={{inset: 0, zIndex: 70, background: `radial-gradient(1200px 800px at 50% 45%, ${color.night} 0%, ${color.nightEdge} 80%)`, opacity: p}}>
      <div className="abs" style={{left: 0, right: 0, top: 300, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 28, transform: `translateY(${16 * (1 - p)}px)`}}>
        <ProductMark size={96} />
        <span className="nw" style={{fontSize: DISPLAY + 24, fontWeight: 700, color: '#fff'}}>{product}</span>
      </div>
      <div className="abs nw" style={{left: 0, right: 0, top: 470, textAlign: 'center', fontSize: HEADING + 4, color: '#dfe5ff', fontWeight: 500}}>{tagline}</div>
      {lines.map((l, i) => (
        <div key={l} className="abs nw" style={{left: 0, right: 0, top: 560 + i * 52, textAlign: 'center', fontSize: BODY + 2, color: '#b9c3ea', opacity: tw(t, on + 0.4 + i * 0.25, 0.5)}}>{l}</div>
      ))}
      <div className="abs nw" style={{left: 0, right: 0, bottom: 56, textAlign: 'center', fontSize: MIN_TEXT, color: '#8f9bc8'}}>{footnote}</div>
    </div>
  );
};
