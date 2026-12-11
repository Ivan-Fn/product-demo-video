#!/usr/bin/env node
// Places the narration on a timeline with planned pauses and writes timing.json.
//
//   node assemble-audio.mjs --narration narration.json --voice-dir voice --out audio/v1
//        [--take t1] [--placeholder] [--pad | --music bed.wav | --no-music] [--wpm 152]
//
// Each scene is: lead silence, the sentence pieces joined by the planned pauses, tail silence.
// Every one-sentence take carries about 0.1 s of silence at each edge, so the silence inserted
// is the planned pause minus 0.2 s (measured: a 0.8 s planned join measured 1.01 s without the
// correction). A sentence may be split inside its take with "split": ["word,"]: the cut goes at
// the quietest 20 ms between that word and the next, never inside a word.
//
// --placeholder needs no takes: word times are estimated at --wpm and the voice is silent. It
// times a storyboard before any voice is paid for, and it is how the example film renders.
//
// Build names: p1, p2 ... for --placeholder builds, s1, s2 ... for builds from macOS `say` takes,
// v1, v2 ... for the real voice. Never reuse a name. The build is written to a temporary folder
// beside --out and renamed when it is complete, so an interrupted build leaves --out free.
//
// Writes into --out (refuses an existing folder, so every build is kept):
//   timing.json                 scene lengths, offsets, words, sentence segments
//   master-voice.wav            voice only, -16 LUFS
//   master-mix.wav              voice with the music bed ducked under it, -16 LUFS
//   <scene>-voice.wav, <scene>-mix.wav   the same cut per scene, for single-scene renders
//   *-voice-placed.wav          the placed voice before loudness normalisation
//   build.json                  the inputs and settings of this build
import fs from 'node:fs';
import path from 'node:path';
import {FPS, SR, concat, decode, die, ensureDir, estimateWords, fade, ffmpeg, loadNarration, loudnorm, parseArgs, quietPoint, rel, remapWords, silence, spoken, takeName, writeWav} from './lib/media.mjs';

const args = parseArgs(process.argv.slice(2), {flags: ['placeholder', 'pad', 'no-music']});
if (!args.narration || !args.out || (!args['voice-dir'] && !args.placeholder)) die('usage: assemble-audio.mjs --narration narration.json --voice-dir voice --out audio/v1 [--take t1] [--placeholder] [--pad | --music file | --no-music]');
const narration = loadNarration(args.narration);
const FINAL = path.resolve(args.out);
if (fs.existsSync(FINAL)) die(`${rel(FINAL)} exists; pick a new version so earlier builds are kept`);
// Work in a temporary folder beside the final one; rename it only when everything is written.
const OUT = `${FINAL}.partial-${process.pid}`;
let complete = false;
process.on('exit', () => {
  if (!complete) fs.rmSync(OUT, {recursive: true, force: true});
});
const placeholder = !!args.placeholder;
const wpm = Number(args.wpm ?? 152);
const take = args.take ?? 't1';
const EDGE = 0.2;
const VOICE = args['voice-dir'] ? path.resolve(args['voice-dir']) : null;
const engines = new Set();

// ---------------------------------------------------------------- pieces of one sentence
function sentencePieces(sceneId, i, x) {
  if (placeholder) {
    const words = estimateWords(x.text, {wpm, start: 0.1});
    const len = (words.at(-1)?.e ?? 0) + 0.1 + 0.05;
    // Split the estimate at the requested words, so a placeholder build has the same pieces.
    const cuts = (x.split ?? []).map((w) => {
      const k = words.findIndex((y) => y.w === w);
      if (k < 0 || k === words.length - 1) die(`scene ${sceneId}: cannot split after "${w}"`);
      return k;
    });
    const bounds = [0, ...cuts.map((k) => k + 1), words.length];
    return bounds.slice(0, -1).map((b0, k) => {
      const ws = words.slice(b0, bounds[k + 1]);
      const s0 = ws[0].s - 0.1;
      const e1 = ws.at(-1).e + 0.1;
      return {audio: silence(e1 - s0), words: ws.map((w) => ({...w, s: w.s - s0, e: w.e - s0})), from: `estimate ${len.toFixed(2)}s`};
    });
  }
  const name = takeName(sceneId, i, x.take ?? take);
  const base = path.join(VOICE, name);
  const file = ['.mp3', '.wav'].map((e) => base + e).find((f) => fs.existsSync(f));
  if (!file) die(`missing take ${rel(base)}.mp3 (run voice.mjs, or build with --placeholder)`);
  if (!fs.existsSync(`${base}.json`)) die(`take ${rel(file)} has no ${path.basename(base)}.json; it is incomplete, so run voice.mjs again`);
  const meta = JSON.parse(fs.readFileSync(`${base}.json`, 'utf8'));
  const want = spoken(x.say ?? x.text, narration.say ?? {});
  if (meta.text !== want) die(`take ${name} was made from "${meta.text}" but the narration now says "${want}"; give the sentence a new "take" name and run voice.mjs`);
  engines.add(meta.engine ?? 'unknown');
  const x0 = decode(file);
  // Anchors use the written words, so map the spoken words (which may carry a spelling for
  // the voice) back onto the sentence as written.
  const words = remapWords(meta.words, x.text);
  const dur = x0.length / SR;
  if (!x.split?.length) return [{audio: x0, words, from: name}];
  const ends = [];
  const starts = [];
  for (const w of x.split) {
    const k = words.findIndex((y) => y.w === w);
    if (k < 0 || k === words.length - 1) die(`${name}: cannot split after "${w}"`);
    // Search only the gap between the two words: the cut must not land inside either.
    const a = words[k].e;
    const b = Math.max(a, words[k + 1].s);
    const q = quietPoint(x0, a, b);
    // Keep about 0.1 s of the take's own pause on each side, like a one-sentence file's edges.
    ends.push(Math.min(q.t, words[k].e + 0.12));
    starts.push(Math.max(q.t, words[k + 1].s - 0.12));
  }
  const lo = [0, ...starts];
  const hi = [...ends, dur];
  return lo.map((a, k) => ({
    audio: x0.slice(Math.round(a * SR), Math.round(hi[k] * SR)),
    words: words.filter((w) => w.s >= a - 1e-6 && w.s < hi[k]).map((w) => ({...w, s: w.s - a, e: w.e - a})),
    from: `${name} ${a.toFixed(2)}-${hi[k].toFixed(2)}s`,
  }));
}

// ---------------------------------------------------------------- place every scene
ensureDir(OUT);
const timing = {version: path.basename(FINAL), fps: FPS, placeholder, edge_silence_subtracted: EDGE, order: [], scenes: {}};
const sceneAudio = {};
let offset = 0;
const report = [];
for (const s of narration.scenes) {
  const pieces = s.sentences.flatMap((x, i) => sentencePieces(s.id, i, x).map((p) => ({...p, sentence: i, text: x.text})));
  const parts = [silence(s.lead)];
  let t = s.lead;
  const words = [];
  const segments = [];
  pieces.forEach((p, k) => {
    const len = p.audio.length / SR;
    const last = segments.at(-1);
    if (last && last.sentence === p.sentence) last.e = +(t + len).toFixed(3);
    else segments.push({s: +t.toFixed(3), e: +(t + len).toFixed(3), text: p.text, sentence: p.sentence, from: p.from});
    for (const w of p.words) words.push({w: w.w, s: +(t + w.s).toFixed(3), e: +(t + w.e).toFixed(3), seg: segments.length - 1});
    parts.push(fade(p.audio));
    t += len;
    if (k < s.pauses.length) {
      const gap = Math.max(0, s.pauses[k] - EDGE);
      parts.push(silence(gap));
      t += gap;
    }
  });
  parts.push(silence(s.tail));
  t += s.tail;
  // Scene length on a whole frame, so the picture and the sound never drift apart.
  const length = Math.ceil(t * FPS - 1e-6) / FPS;
  const y = concat(parts);
  const full = new Float32Array(Math.round(length * SR));
  full.set(y.subarray(0, full.length));
  sceneAudio[s.id] = full;
  timing.order.push(s.id);
  timing.scenes[s.id] = {length: +length.toFixed(4), offset: +offset.toFixed(4), words, segments: segments.map(({s: a, e, text}) => ({s: a, e, text})), planned_pauses: s.pauses, lead: s.lead, tail: s.tail};
  const speech = segments.reduce((a, g) => a + (g.e - g.s), 0);
  report.push({scene: s.id, length: length.toFixed(2), speech: speech.toFixed(2), words: words.length, hold_after_voice: (length - (segments.at(-1)?.e ?? 0)).toFixed(2)});
  offset += length;
}
timing.voice_engines = placeholder ? [] : [...engines].sort();
fs.writeFileSync(path.join(OUT, 'timing.json'), JSON.stringify(timing, null, 1));

// ---------------------------------------------------------------- voice stems
for (const id of timing.order) writeWav(path.join(OUT, `${id}-voice-placed.wav`), sceneAudio[id]);
const master = concat(timing.order.map((id) => sceneAudio[id]));
writeWav(path.join(OUT, 'master-voice-placed.wav'), master);
const total = master.length / SR;

// ---------------------------------------------------------------- music bed
let bed = null;
if (args.music) {
  bed = path.join(OUT, 'bed-full.wav');
  ffmpeg(['-stream_loop', '-1', '-i', path.resolve(args.music), '-t', String(total), '-ac', '2', '-ar', String(SR), '-af', `volume=0.5,afade=t=in:d=1.5,afade=t=out:st=${Math.max(0, total - 3)}:d=3`, bed]);
} else if (args.pad && !args['no-music']) {
  // A soft synthesised pad (no licence to clear): six sine pairs with slow tremolo, low-passed.
  const notes = [146.83, 220.0, 293.66, 329.63, 369.99, 440.0];
  const amps = [0.16, 0.12, 0.1, 0.07, 0.06, 0.04];
  const expr = notes.map((f, i) => `${amps[i]}*(sin(2*PI*${f}*t)+sin(2*PI*${(f * 1.0035).toFixed(3)}*t))*(0.62+0.38*sin(2*PI*${(0.05 + 0.013 * i).toFixed(3)}*t+${(i * 1.3).toFixed(2)}))`).join('+');
  bed = path.join(OUT, 'bed-full.wav');
  ffmpeg(['-f', 'lavfi', '-i', `aevalsrc=exprs=${expr}|${expr}:s=${SR}:d=${total + 1}`, '-af', `lowpass=f=1400,aecho=0.8:0.7:420|690:0.22|0.14,volume=0.20,afade=t=in:d=2.5,afade=t=out:st=${Math.max(0, total - 3.5)}:d=3.5,atrim=end=${total}`, bed]);
}

// ---------------------------------------------------------------- mix and loudness
// The bed is ducked by the voice (sidechain compression), then the mix and the voice-only stem
// each go through two-pass loudnorm to -16 LUFS integrated and -2.0 dBTP. Per-scene stems are
// cut from these masters, so every scene sits at the same level as in the full film (a scene
// without narration keeps its bed instead of failing to normalise silence).
const voiceOut = path.join(OUT, 'master-voice.wav');
const mixOut = path.join(OUT, 'master-mix.wav');
const voicePlaced = path.join(OUT, 'master-voice-placed.wav');
if (placeholder) {
  // Silent voice: nothing to normalise. The mix is the bed at its own level (or silence).
  fs.copyFileSync(voicePlaced, voiceOut);
  if (bed) ffmpeg(['-i', bed, '-ac', '2', '-ar', String(SR), mixOut]);
  else fs.copyFileSync(voicePlaced, mixOut);
} else {
  loudnorm(voicePlaced, voiceOut);
  if (!bed) fs.copyFileSync(voiceOut, mixOut);
  else {
    const pre = path.join(OUT, 'master-mix-pre.wav');
    ffmpeg(['-i', voicePlaced, '-i', bed, '-filter_complex', '[0:a]asplit=2[vo][sc];[1:a][sc]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=500[duck];[vo][duck]amix=inputs=2:normalize=0:duration=first[mix]', '-map', '[mix]', pre]);
    loudnorm(pre, mixOut);
    fs.rmSync(pre);
  }
}
for (const id of timing.order) {
  const {length, offset: off} = timing.scenes[id];
  for (const [src, kind] of [[mixOut, 'mix'], [voiceOut, 'voice']]) {
    ffmpeg(['-i', src, '-af', `atrim=start=${off}:end=${off + length},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, length - 0.01)}:d=0.01`, path.join(OUT, `${id}-${kind}.wav`)]);
  }
}

fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({narration: path.resolve(args.narration), voice_dir: VOICE, take, placeholder, voice_engines: timing.voice_engines, wpm: placeholder ? wpm : undefined, music: args.music ?? (args.pad ? 'synthesised pad' : 'none'), total_seconds: +total.toFixed(2), built_at: new Date().toISOString()}, null, 1));

if (fs.existsSync(FINAL)) die(`${rel(FINAL)} appeared while building; this build is discarded`);
fs.renameSync(OUT, FINAL);
complete = true;
console.table(report);
// The viewer sees the scene's screen while it is narrated, so a long silent tail reads as dead
// air. Holds over 1.5 s are for the end card only.
const longTails = report.slice(0, -1).filter((r) => Number(r.hold_after_voice) > 1.5);
if (longTails.length) console.warn(`WARN silent tail over 1.5 s on ${longTails.map((r) => `${r.scene} (${r.hold_after_voice} s)`).join(', ')}: shorten the tail unless the screen needs reading time after the voice`);
console.log(`total ${total.toFixed(2)} s, ${timing.order.length} scenes -> ${rel(FINAL)}${placeholder ? ' (placeholder timing: re-time after the voice is made)' : ''}`);
