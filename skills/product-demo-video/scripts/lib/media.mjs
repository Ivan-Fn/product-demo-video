// Shared helpers for the pipeline scripts: argument parsing, ffmpeg calls, audio decoding and
// WAV writing, loudness measurement, word timing. Node 20.19 or later and ffmpeg on PATH; no npm
// packages.
import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SR = 44100;
export const FPS = 30;

/** --key value and --flag arguments into an object; bare words into `_`. */
export function parseArgs(argv, {flags = []} = {}) {
  const out = {_: []};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      out._.push(a);
      continue;
    }
    const [k, inline] = a.slice(2).split('=', 2);
    if (inline !== undefined) out[k] = inline;
    else if (flags.includes(k) || i + 1 >= argv.length || argv[i + 1].startsWith('--')) out[k] = true;
    else out[k] = argv[++i];
  }
  return out;
}

export function die(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

export function have(cmd) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], {encoding: 'utf8'});
  return r.status === 0 ? r.stdout.trim().split('\n')[0] : null;
}

/** Run ffmpeg; never overwrites (-n). Throws with ffmpeg's own message on failure. */
export function ffmpeg(args, {input, overwrite = false} = {}) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', overwrite ? '-y' : '-n', ...args], {input, maxBuffer: 1 << 30});
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(' ')}\n${r.stderr?.toString()}`);
  return r;
}

export function ffprobeDuration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error(`ffprobe failed on ${file}: ${r.stderr}`);
  return Number(r.stdout.trim());
}

/** Decode any audio file to mono float samples at 44.1 kHz. */
export function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], {maxBuffer: 1 << 30});
  if (r.status !== 0) throw new Error(`cannot decode ${file}: ${r.stderr}`);
  const b = r.stdout;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

/** Write mono float samples as a 16-bit stereo WAV. Refuses to overwrite. */
export function writeWav(file, samples) {
  if (fs.existsSync(file)) throw new Error(`${file} exists; refusing to overwrite`);
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
    buf.writeInt16LE(v, 44 + i * 4);
    buf.writeInt16LE(v, 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

export function concat(parts) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float32Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export const silence = (seconds) => new Float32Array(Math.max(0, Math.round(seconds * SR)));

/** 12 ms fade in and out, so a cut never clicks. */
export function fade(x, seconds = 0.012) {
  const y = Float32Array.from(x);
  const n = Math.min(Math.round(seconds * SR), Math.floor(y.length / 2));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    y[i] *= g;
    y[y.length - 1 - i] *= g;
  }
  return y;
}

/** RMS of a window. */
export function rms(x, from, len) {
  let s = 0;
  const end = Math.min(x.length, from + len);
  for (let i = from; i < end; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, end - from) + 1e-12);
}

/**
 * Quietest 20 ms point between a and b seconds: where to cut between two words. The result
 * always lies inside [a, b]. When the gap is shorter than the window, the cut goes at its
 * middle, so it never lands inside the next word.
 */
export function quietPoint(x, a, b) {
  const i0 = Math.round(a * SR);
  const i1 = Math.round(Math.max(a, b) * SR);
  const win = Math.round(0.02 * SR);
  const step = Math.round(0.005 * SR);
  if (i1 - i0 < win) return {t: (i0 + i1) / 2 / SR, rms: rms(x, i0, Math.max(1, i1 - i0))};
  let best = Infinity;
  let at = Math.round((i0 + i1) / 2);
  for (let i = i0; i + win <= i1; i += step) {
    const r = rms(x, i, win);
    if (r < best) {
      best = r;
      at = i + win / 2;
    }
  }
  return {t: Math.min(i1, Math.max(i0, at)) / SR, rms: best};
}

/** Words with start and end times from ElevenLabs character alignment; null when there is none. */
export function wordsFromAlignment(al) {
  if (!al || !Array.isArray(al.characters) || !Array.isArray(al.character_start_times_seconds) || !Array.isArray(al.character_end_times_seconds)) return null;
  const out = [];
  let cur = '';
  let cs = 0;
  let lastAlnumEnd = 0;
  al.characters.forEach((c, i) => {
    const s = al.character_start_times_seconds[i];
    const e = al.character_end_times_seconds[i];
    if (/\s/.test(c)) {
      if (cur) out.push({w: cur, s: cs, e: lastAlnumEnd});
      cur = '';
      return;
    }
    if (!cur) cs = s;
    cur += c;
    if (/[\p{L}\p{N}]/u.test(c)) lastAlnumEnd = e;
  });
  if (cur) out.push({w: cur, s: cs, e: lastAlnumEnd});
  return out;
}

/**
 * Estimated word times for a sentence spoken at `wpm`, starting at `start` seconds and
 * spread by word length. Used for placeholder audio and for voices without alignment.
 */
export function estimateWords(text, {wpm = 152, start = 0.1, span} = {}) {
  const ws = text.split(/\s+/).filter(Boolean);
  const total = span ?? (ws.length * 60) / wpm;
  const weight = ws.map((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 2);
  const sum = weight.reduce((a, b) => a + b, 0);
  let t = start;
  return ws.map((w, i) => {
    const d = (total * weight[i]) / sum;
    const o = {w, s: +t.toFixed(3), e: +(t + d * 0.88).toFixed(3)};
    t += d;
    return o;
  });
}

/** Two-pass loudness measurement with ffmpeg's loudnorm. */
export function measureLoudness(file, {I = -16, TP = -2.0, LRA = 11} = {}) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', `loudnorm=I=${I}:TP=${TP}:LRA=${LRA}:print_format=json`, '-f', 'null', '-'], {encoding: 'utf8', maxBuffer: 1 << 28});
  const err = r.stderr ?? '';
  const i = err.lastIndexOf('{');
  if (i < 0) throw new Error(`no loudness reading for ${file}`);
  return JSON.parse(err.slice(i, err.indexOf('}', i) + 1));
}

/**
 * Normalise to -16 LUFS integrated, -2.0 dBTP, with the measured values (second pass, linear).
 * -2.0 rather than -1.5 leaves headroom for the share copy's AAC encode, which raised the true
 * peak of one film from -1.5 to -0.7 dBTP and failed QA's -1.0 limit.
 */
export function loudnorm(src, dst, {I = -16, TP = -2.0, LRA = 11} = {}) {
  const m = measureLoudness(src, {I, TP, LRA});
  if (!Number.isFinite(Number(m.input_i))) throw new Error(`${src} is silent; nothing to normalise`);
  ffmpeg(['-i', src, '-af', `loudnorm=I=${I}:TP=${TP}:LRA=${LRA}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=${SR}`, '-ar', String(SR), dst]);
}

export function ensureDir(d) {
  fs.mkdirSync(d, {recursive: true});
  return d;
}

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    die(`cannot read ${file}: ${e.message}`);
  }
}

export const rel = (p) => path.relative(process.cwd(), p) || '.';

/** sha256 of strings, buffers or files ({file: path}), in order. */
export function sha256(...parts) {
  const h = crypto.createHash('sha256');
  for (const p of parts) {
    if (p && typeof p === 'object' && 'file' in p) {
      const fd = fs.openSync(p.file, 'r');
      const buf = Buffer.alloc(1 << 20);
      let n;
      while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
      fs.closeSync(fd);
    } else h.update(typeof p === 'string' ? p : Buffer.from(p));
    h.update('\0');
  }
  return h.digest('hex');
}

/** sha256 over every file under a folder, by relative path, skipping node_modules and dot folders. */
export function hashTree(dir) {
  const files = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
      if (f.name === 'node_modules' || f.name.startsWith('.')) continue;
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(dir);
  return sha256(...files.flatMap((f) => [path.relative(dir, f), {file: f}]));
}

/** Write a file through a temporary name and a rename, so an interrupted run leaves no half file. */
export function writeAtomic(file, data) {
  const tmp = `${file}.part-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

/** A positive finite number from an option, or die naming the option. */
export function positive(value, name) {
  const n = Number(value);
  if (value === true || value === '' || !Number.isFinite(n) || n <= 0) die(`--${name} must be a positive number, not ${JSON.stringify(value)}`);
  return n;
}

/** Scene ids become file names: letters, digits, - and _ only, and not a name the scripts use. */
export const SCENE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
export const RESERVED_IDS = new Set(['master', 'bed', 'build', 'timing', 'source', 'props', 'scene']);

/** Normalised narration: every scene's sentences as {text, say, take, split}. */
export function loadNarration(file) {
  const n = readJson(file);
  if (!Array.isArray(n.scenes)) die(`${file}: "scenes" must be a list`);
  const ids = new Set();
  for (const s of n.scenes) {
    if (!s.id) die(`${file}: a scene has no id`);
    if (typeof s.id !== 'string' || !SCENE_ID.test(s.id)) die(`${file}: scene id ${JSON.stringify(s.id)} may use only letters, digits, - and _ (it becomes a file name)`);
    if (RESERVED_IDS.has(s.id.toLowerCase())) die(`${file}: scene id "${s.id}" is reserved for the build's own files; rename the scene`);
    if (ids.has(s.id)) die(`${file}: scene id ${s.id} is used twice`);
    ids.add(s.id);
    s.sentences = (s.sentences ?? []).map((x) => (typeof x === 'string' ? {text: x} : x));
    const pieces = s.sentences.reduce((a, x) => a + 1 + (x.split?.length ?? 0), 0);
    s.pauses = s.pauses ?? [];
    if (pieces > 0 && s.pauses.length !== pieces - 1) die(`${file}: scene ${s.id} has ${pieces} pieces, so it needs ${pieces - 1} pauses, not ${s.pauses.length}`);
    s.lead = s.lead ?? 0.3;
    s.tail = s.tail ?? 0.6;
  }
  return n;
}

/** The text sent to the voice: the written text with the narration's spoken spellings applied. */
export function spoken(text, say = {}) {
  let out = text;
  for (const [written, sayIt] of Object.entries(say)) out = out.split(written).join(sayIt);
  return out;
}

export const takeName = (sceneId, index, take) => `${sceneId}-${String(index + 1).padStart(2, '0')}-${take}`;

/**
 * Word times for the written text from word times of the spoken text. The narration may spell
 * a word for the voice ("Kay eights" for "K8s"); scene anchors use the written
 * words. Matching words keep their times; each unmatched run of written words shares the time
 * of the spoken words between the same two matches.
 */
export function remapWords(spokenWords, writtenText) {
  const key = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const W = writtenText.split(/\s+/).filter(Boolean);
  const S = spokenWords;
  const a = W.map(key);
  const b = S.map((x) => key(x.w));
  const dp = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] && a[i] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j] && a[i]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const out = new Array(W.length);
  for (const [i, j] of pairs) out[i] = {w: W[i], s: S[j].s, e: S[j].e};
  const bounds = [[-1, -1], ...pairs, [W.length, S.length]];
  for (let k = 0; k < bounds.length - 1; k++) {
    const [i0, j0] = bounds[k];
    const [i1, j1] = bounds[k + 1];
    const n = i1 - i0 - 1;
    if (n <= 0) continue;
    const from = j1 - j0 - 1 > 0 ? S[j0 + 1].s : (S[j0]?.e ?? 0);
    const to = j1 - j0 - 1 > 0 ? S[j1 - 1].e : (S[j1]?.s ?? from);
    const step = (to - from) / n;
    for (let q = 0; q < n; q++) out[i0 + 1 + q] = {w: W[i0 + 1 + q], s: +(from + q * step).toFixed(3), e: +(from + (q + 1) * step).toFixed(3)};
  }
  return out;
}
