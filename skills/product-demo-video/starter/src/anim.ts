import {Easing, interpolate, spring, type SpringConfig} from 'remotion';
import {FPS} from './theme';

// Every component takes `t`, the time in seconds on its scene's own timeline, and computes its
// state from it. Nothing keeps state between frames, so any frame renders on its own and a
// still at any second matches the video.

export const E = {
  in: Easing.in(Easing.cubic),
  out: Easing.out(Easing.cubic),
  outStrong: Easing.out(Easing.poly(4)),
  inOut: Easing.inOut(Easing.cubic),
  sine: Easing.inOut(Easing.sin),
  linear: Easing.linear,
};

/** Tween from `from` to `to` between `start` and `start + dur` seconds, clamped on both sides. */
export const tw = (t: number, start: number, dur: number, from = 0, to = 1, ease: (x: number) => number = E.out): number => {
  // `start` may be Infinity ("never") or -Infinity ("from the start"); interpolate needs finite ranges.
  if (start === Infinity) return from;
  if (start === -Infinity) return to;
  return interpolate(t, [start, start + Math.max(dur, 1e-6)], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
};

/** Spring progress from 0 to about 1 (it may overshoot), started at `start` seconds. */
export const sp = (t: number, start: number, config: Partial<SpringConfig> = SMOOTH): number =>
  t < start ? 0 : spring({frame: (t - start) * FPS, fps: FPS, config});

/** No overshoot: cards and panels arriving. */
export const SMOOTH: Partial<SpringConfig> = {damping: 200, stiffness: 120, mass: 0.7};
/** A small overshoot: a row or card lifted forward. */
export const LIFT: Partial<SpringConfig> = {damping: 13, stiffness: 170, mass: 0.8};
/** More bounce: chips, pills, badges. */
export const POP: Partial<SpringConfig> = {damping: 11, stiffness: 160, mass: 0.7};

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** Visible between `on` and `off`: fades in over `fadeIn`, out over `fadeOut`. */
export const window01 = (t: number, on: number, off = Infinity, fadeIn = 0.35, fadeOut = 0.3) =>
  tw(t, on, fadeIn) * (1 - tw(t, off, fadeOut, 0, 1, E.in));
