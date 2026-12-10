import {createContext, useContext} from 'react';
import {FPS} from './theme';

// timing.json is written by scripts/assemble-audio.mjs. It holds, for each scene, its length,
// its offset in the master, every narrated word with start and end times on the scene's own
// timeline, and one segment per sentence. Every screen change is anchored to a word, so a new
// voice take or a new pause moves the picture with it.

export type Word = {w: string; s: number; e: number; seg: number};
export type Segment = {s: number; e: number; text: string};
export type SceneTiming = {length: number; offset: number; words: Word[]; segments: Segment[]};
export type Timing = {version: string; fps: number; order: string[]; scenes: Record<string, SceneTiming>};

const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9'-]/g, '');

export const frames = (seconds: number) => Math.round(seconds * FPS);
export const totalFrames = (timing: Timing) => timing.order.reduce((a, id) => a + frames(timing.scenes[id].length), 0);

/**
 * Anchors for one scene.
 *
 * `w('payments')` is the start of that word. It throws if the word is missing, so an anchor
 * left behind by a narration change fails the render instead of firing at second 0. It also
 * throws if the word occurs more than once and no occurrence is given, because an anchor on a
 * repeated word silently picks the wrong one: pass `w('role', 2)` to choose.
 */
export const anchors = (timing: Timing, id: string) => {
  const d = timing.scenes[id];
  if (!d) throw new Error(`timing.json has no scene "${id}"`);
  const find = (word: string, occ?: number) => {
    const hits = d.words.filter((x) => norm(x.w) === norm(word));
    if (hits.length === 0) throw new Error(`${id}: no word "${word}" in the narration`);
    if (occ === undefined && hits.length > 1) throw new Error(`${id}: "${word}" occurs ${hits.length} times; pass the occurrence`);
    const hit = hits[(occ ?? 1) - 1];
    if (!hit) throw new Error(`${id}: "${word}" occurs ${hits.length} times, not ${occ}`);
    return hit;
  };
  const lastSeg = d.segments[d.segments.length - 1];
  return {
    id,
    len: d.length,
    offset: d.offset,
    /** start of a word, in scene seconds */
    w: (word: string, occ?: number) => find(word, occ).s,
    /** end of a word */
    we: (word: string, occ?: number) => find(word, occ).e,
    /** start and end of sentence `i` (0-based) */
    seg: (i: number) => d.segments[i]?.s ?? 0,
    segEnd: (i: number) => d.segments[i]?.e ?? d.length,
    /** when the last sentence ends: the hold runs from here to `len` */
    voiceEnd: lastSeg ? lastSeg.e : 0,
  };
};
export type Anchors = ReturnType<typeof anchors>;

export const TimingContext = createContext<Timing | null>(null);

/** Anchors for a scene, from the timing passed to the composition. */
export const useScene = (id: string): Anchors => {
  const timing = useContext(TimingContext);
  if (!timing) throw new Error('No timing: render inside <TimingContext.Provider>');
  return anchors(timing, id);
};
