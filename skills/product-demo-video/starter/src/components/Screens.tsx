import type {CSSProperties, ReactNode} from 'react';
import {E, LIFT, POP, clamp01, sp, tw} from '../anim';
import {BODY, HEADING, MIN_TEXT, color, radius} from '../theme';
import {Card} from './Stage';

// Recreated screens: the product's own page, a vendor console card and a chat window.
//
// These are simplified recreations built from saved page text, not screenshots. Only the part
// the narration talks about is legible; everything else is left out or drawn as grey bars.
// That keeps the frame readable at share-copy size and keeps out the dates, emails, ids and
// build names that real captures carry.

// ------------------------------------------------------------------ small marks
/** The fictional product's logo: a plain geometric mark. Replace it with the real product's. */
export const ProductMark = ({size = 34}: {size?: number}) => (
  <svg width={size} height={size} viewBox="0 0 34 34">
    <rect x="1" y="1" width="32" height="32" rx="9" fill={color.product} />
    <circle cx="11" cy="17" r="4" fill="#fff" />
    <circle cx="24" cy="10" r="3" fill="#fff" />
    <circle cx="24" cy="24" r="3" fill="#fff" />
    <path d="M14.5 15.5 L21.5 11 M14.5 18.5 L21.5 23" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** A neutral "app grid" mark for a vendor console. Do not draw a real vendor's logo. */
export const ConsoleMark = ({size = 30}: {size?: number}) => (
  <svg width={size} height={size} viewBox="0 0 30 30">
    {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={3 + c * 9} y={3 + r * 9} width="6" height="6" rx="1.5" fill="#fff" opacity={0.9} />))}
  </svg>
);

export const Bar = ({w, h = 14, tone = '#e3e6ef'}: {w: number; h?: number; tone?: string}) => <span style={{display: 'inline-block', width: w, height: h, borderRadius: h / 2, background: tone}} />;

// ------------------------------------------------------------------ product page frame
export type NavItem = {label: string; active?: boolean};

/**
 * The product's own page: dark top bar with the product mark and a breadcrumb, a left
 * navigation, and a content area for children. Give product screens a hold of at least 4 s:
 * they carry the claim, and earlier films let them fly past while vendor screens lingered.
 */
export const ProductPage = ({x = 110, y = 90, w = 1700, h = 860, p = 1, product, crumb, nav, drift = 0, children}: {x?: number; y?: number; w?: number; h?: number; p?: number; product: string; crumb: string; nav: NavItem[]; drift?: number; children?: ReactNode}) => (
  <Card x={x} y={y} w={w} h={h} p={p} style={{overflow: 'hidden', background: color.paperSoft, transform: `translateY(${(1 - clamp01(p)) * 30}px) rotateY(${-2 + 2 * drift}deg) translateX(${-20 * drift}px)`}}>
    <div className="abs" style={{left: 0, top: 0, right: 0, height: 72, background: color.productDark}} />
    <div className="abs" style={{left: 28, top: 17, display: 'flex', alignItems: 'center', gap: 14}}>
      <ProductMark size={38} />
      <span className="nw" style={{color: '#fff', fontSize: MIN_TEXT + 4, fontWeight: 700}}>{product}</span>
      <span className="nw" style={{color: '#aeb3c2', fontSize: MIN_TEXT + 2, marginLeft: 14}}>{crumb}</span>
    </div>
    <div className="abs" style={{left: 0, top: 72, bottom: 0, width: 250, background: '#fff', borderRight: `1px solid ${color.line}`, paddingTop: 24}}>
      {nav.map((n) => (
        <div key={n.label} className="nw" style={{margin: '4px 14px', padding: '12px 16px', borderRadius: 10, fontSize: MIN_TEXT + 1, fontWeight: n.active ? 700 : 500, color: n.active ? color.product : color.inkSoft, background: n.active ? color.productSoft : 'transparent'}}>
          {n.label}
        </div>
      ))}
    </div>
    <div className="abs" style={{left: 250, top: 72, right: 0, bottom: 0}}>{children}</div>
  </Card>
);

// ------------------------------------------------------------------ vendor console card
/**
 * A vendor console, recreated in neutral styling: a header with a generic mark and the
 * console's plain name ("Cloud admin console"), then rows. Scale it to fill most of the frame;
 * its text must be at least as large as the product's screens.
 */
export const ConsoleCard = ({x, y, w, h, p = 1, console: name, section, children, style}: {x: number; y: number; w: number; h: number; p?: number; console: string; section?: string; children?: ReactNode; style?: CSSProperties}) => (
  <Card x={x} y={y} w={w} h={h} p={p} style={{overflow: 'hidden', zIndex: 10, ...style}}>
    <div className="abs" style={{left: 0, top: 0, right: 0, height: 70, background: color.vendor}} />
    <div className="abs" style={{left: 26, top: 19, display: 'flex', alignItems: 'center', gap: 14}}>
      <ConsoleMark size={32} />
      <span className="nw" style={{color: '#fff', fontSize: MIN_TEXT + 4, fontWeight: 600}}>{name}</span>
    </div>
    {section ? <div className="abs nw" style={{left: 36, top: 100, fontSize: HEADING, fontWeight: 700}}>{section}</div> : null}
    <div className="abs" style={{left: 36, right: 36, top: section ? 170 : 100, bottom: 24}}>{children}</div>
  </Card>
);

/** A table for a console or product page. A row with `liftAt` is lifted forward at that second. */
export const Table = ({t, cols, rows, widths, size = BODY}: {t: number; cols: string[]; widths: number[]; size?: number; rows: {cells: ReactNode[]; at?: number; liftAt?: number; tone?: 'bad' | 'good'}[]}) => (
  <div>
    <div style={{display: 'flex', padding: '0 18px 12px', borderBottom: `2px solid ${color.line}`}}>
      {cols.map((c, i) => (
        <span key={c} className="nw" style={{width: widths[i], fontSize: MIN_TEXT, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: color.inkFaint}}>{c}</span>
      ))}
    </div>
    {rows.map((r, k) => {
      const a = r.at === undefined ? 1 : tw(t, r.at, 0.4, 0, 1, E.out);
      const l = r.liftAt === undefined ? 0 : sp(t, r.liftAt, LIFT);
      const tone = r.tone && l > 0.3 ? (r.tone === 'bad' ? color.badSoft : color.goodSoft) : '#fff';
      return (
        <div key={k} style={{display: 'flex', alignItems: 'center', padding: `${Math.round(size * 0.65)}px 18px`, borderBottom: `1px solid ${color.line}`, fontSize: size, background: tone, borderRadius: l > 0.05 ? radius.row : 0, opacity: a, transform: `translateY(${8 * (1 - a)}px) scale(${1 + 0.03 * Math.min(1.2, l)})`, boxShadow: l > 0.05 ? `0 ${16 * l}px ${40 * l}px rgba(10,20,80,${(0.22 * clamp01(l)).toFixed(3)})` : undefined, position: 'relative', zIndex: l > 0.05 ? 5 : 1}}>
          {r.cells.map((c, i) => (
            <span key={i} style={{width: widths[i], paddingRight: 16, lineHeight: 1.35}}>{c}</span>
          ))}
        </div>
      );
    })}
  </div>
);

// ------------------------------------------------------------------ chat window
export type ChatMessage = {
  at: number; // second the message appears
  who: string;
  initials: string;
  tint: string; // avatar colour
  text: ReactNode;
  bot?: boolean; // the AI agent: shows an APP badge
  badge?: string; // a note about the person, e.g. "no payments access"
  badgeAt?: number;
};

/**
 * A generic team chat window (channel header, avatars, an APP badge for the agent). Not a real
 * chat product's styling. `size` is the message text size; everything else scales with it, so a
 * window that fills the frame also has text as large as the product's screens.
 */
export const ChatWindow = ({t, x, y, w, h, p = 1, channel, messages, size = BODY + 2}: {t: number; x: number; y: number; w: number; h: number; p?: number; channel: string; messages: ChatMessage[]; size?: number}) => {
  const k = size / (BODY + 2);
  return (
  <Card x={x} y={y} w={w} h={h} p={p} style={{overflow: 'hidden', zIndex: 20}}>
    <div className="abs" style={{left: 0, top: 0, right: 0, height: 74, background: '#2d2a4a'}} />
    <div className="abs nw" style={{left: 32, top: 19, fontSize: MIN_TEXT + 6, fontWeight: 700, color: '#fff'}}>Team chat</div>
    <div className="abs nw" style={{left: 220, top: 22, fontSize: MIN_TEXT + 3, color: 'rgba(255,255,255,.8)'}}># {channel}</div>
    <div className="abs" style={{left: 40, right: 40, top: 110, display: 'flex', flexDirection: 'column', gap: 34 * k}}>
      {messages.map((m, i) => {
        const a = tw(t, m.at, 0.4, 0, 1, E.out);
        if (a <= 0.001) return null;
        const bp = m.badge ? sp(t, m.badgeAt ?? m.at, POP) : 0;
        return (
          <div key={i} style={{display: 'flex', gap: 22, opacity: a, transform: `translateY(${12 * (1 - a)}px)`}}>
            <div style={{width: 66 * k, height: 66 * k, borderRadius: 14, background: m.bot ? color.productSoft : m.tint, color: m.bot ? color.product : '#fff', fontWeight: 700, fontSize: (MIN_TEXT + 2) * k, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>{m.initials}</div>
            <div>
              <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
                <span className="nw" style={{fontSize: BODY * k, fontWeight: 700}}>{m.who}</span>
                {m.bot ? <span className="nw" style={{fontSize: (MIN_TEXT - 4) * k, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: '#eceef2', color: color.inkSoft}}>APP</span> : null}
                {m.badge ? <span className="nw" style={{fontSize: MIN_TEXT * k, fontWeight: 700, padding: '4px 12px', borderRadius: 10, background: color.badSoft, color: '#8f2416', opacity: clamp01(bp * 1.5), display: 'inline-block', transform: `scale(${0.85 + 0.15 * Math.min(1, bp)})`}}>{m.badge}</span> : null}
              </div>
              <div style={{fontSize: size, lineHeight: 1.45, marginTop: 6}}>{m.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  </Card>
  );
};

/** An @mention, styled for the chat window. */
export const Mention = ({children}: {children: ReactNode}) => (
  <span style={{color: '#1d5fa8', background: '#e6f1fb', borderRadius: 5, padding: '0 5px', fontWeight: 600}}>@{children}</span>
);
