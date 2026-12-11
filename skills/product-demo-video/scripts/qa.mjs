#!/usr/bin/env node
// Checks a rendered film before anyone watches it.
//
//   node qa.mjs renders/v1/master.mp4 --out qa/v1 [--timing audio/v1/timing.json]
//        [--narration narration.json] [--whisper] [--max-mb 25] [--every 2]
//        [--blank-seconds 1] [--lufs -16] [--detail 2.0]
//
// 1. Contact sheets: one tile every --every seconds, 6 across, in <out>/sheet-NN.png. Read
//    them: a sheet shows in a minute what scrubbing the film takes ten minutes to show.
// 2. Empty frames: a frame is "background only" when its centre band (the area between the
//    section tag and the caption) has almost no edges. FAIL on any stretch of --blank-seconds or
//    more, and when the frames cannot be decoded. FAIL when frame 0 is background only: it is
//    the poster a player shows before play. With --timing, also FAIL when any sampled frame from
//    0.1 s before to 0.3 s after a scene starts is empty (a cut must never flash the background),
//    and when the file's length differs from the timing by more than 0.1 s.
// 2b. Frozen picture: ffmpeg freezedetect. WARN on each still stretch of --freeze-warn (5) s or
//    more. A screen that sits still while the voice talks reads as a slide: add a beat on a word
//    (a mark, a ring, a row). Never fix it with a continuous zoom: text shimmers. Warn only,
//    unless --freeze-fail is given.
// 2d. Last reveal (with --timing): WARN when a scene's picture last changes less than
//    --settle (2.0) s before the scene ends. A verdict, a final node or a takeaway shown 1 s
//    before the cut cannot be read. Each sampled frame is compared with the scene's final
//    frame; the scene has settled from the last frame where more than --change (8) of the
//    192x108 pixels differ by over 32 grey levels. A small reveal such as a status pill counts;
//    background drift and compression noise do not.
// 2c. Silence between scenes (with --timing, voiced builds): FAIL when the gap from one scene's
//    last word to the next scene's first word is over --max-gap (1.5) s. The end card is exempt.
// 3. Loudness: integrated loudness within 1 LU of --lufs (-16), true peak at or below -1 dBTP.
//    A voiced build (timing without placeholder) that is silent FAILs.
// 4. Size: with --max-mb, FAIL when the file is larger (share copies stay under 25 MB).
// 5. Narration order (optional, --whisper): transcribes each scene (or the whole file) with
//    Whisper and compares it with narration.json in order. Uses WHISPER_BIN if set, else
//    mlx_whisper, else whisper on PATH. Whisper writes numbers as digits, so listen once for
//    spelled-out acronyms and numbers it cannot tell apart. FAIL when a narrated scene is missing
//    from the timing, when no sentence was compared, or when Whisper itself fails; WARN only when
//    no Whisper is installed.
//
// --out must be a new folder (one QA round per folder, so a report never points at another
// film's sheets). Writes <out>/qa-report.md and <out>/qa.json. Exits 1 when any check FAILs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {die, ensureDir, ffmpeg, have, loadNarration, measureLoudness, parseArgs, readJson, rel} from './lib/media.mjs';

const args = parseArgs(process.argv.slice(2), {flags: ['whisper']});
const video = args._[0] && path.resolve(args._[0]);
if (!video || !args.out) die('usage: qa.mjs <video.mp4> --out qa/v1 [--timing timing.json] [--narration narration.json] [--whisper] [--max-mb 25]');
if (!fs.existsSync(video)) die(`${video} not found`);
const outPath = path.resolve(args.out);
if (fs.existsSync(outPath) && fs.readdirSync(outPath).length) die(`${rel(outPath)} is not empty; use a new --out for each QA round`);
const out = ensureDir(outPath);
const timing = args.timing ? readJson(path.resolve(args.timing)) : null;
const narration = args.narration ? loadNarration(path.resolve(args.narration)) : null;
const every = Number(args.every ?? 2);
const blankSeconds = Number(args['blank-seconds'] ?? 1);
const target = Number(args.lufs ?? -16);
const DETAIL = Number(args.detail ?? 2.0);
const FREEZE_WARN = Number(args['freeze-warn'] ?? 5);
const FREEZE_FAIL = Number(args['freeze-fail'] ?? Infinity);
const MAX_GAP = Number(args['max-gap'] ?? 1.5);
const SETTLE = Number(args.settle ?? 2.0);
const CHANGE = Number(args.change ?? 8);

const results = [];
const add = (check, status, detail) => {
  results.push({check, status, detail});
  console.log(`${status.padEnd(4)} ${check}: ${detail}`);
};

// ---------------------------------------------------------------- probe
const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height,r_frame_rate', '-of', 'json', video], {encoding: 'utf8'});
if (pr.status !== 0) die(`ffprobe cannot read ${rel(video)}: ${pr.stderr}`);
const probe = JSON.parse(pr.stdout);
const duration = Number(probe.format.duration);
const vstream = probe.streams.find((s) => s.codec_type === 'video');
if (!vstream || !Number.isFinite(duration)) die(`${rel(video)} has no video stream or no duration`);
const hasAudio = probe.streams.some((s) => s.codec_type === 'audio');
const sizeMb = Number(probe.format.size) / 1e6;
add('file', 'INFO', `${duration.toFixed(2)} s, ${vstream.width}x${vstream.height}, ${vstream.r_frame_rate} fps, ${sizeMb.toFixed(1)} MB`);

// ---------------------------------------------------------------- contact sheets
const sheetPattern = path.join(out, 'sheet-%02d.png');
ffmpeg(['-i', video, '-vf', `fps=1/${every},scale=384:216,tile=6x5:padding=4:color=white`, '-vsync', 'vfr', sheetPattern]);
const sheets = fs.readdirSync(out).filter((f) => /^sheet-\d+\.png$/.test(f));
add('contact sheets', 'INFO', `${sheets.length} sheet(s), tile n (from 0) is ${every} x n seconds, 30 tiles a sheet: ${sheets.map((s) => rel(path.join(out, s))).join(', ')}`);

// ---------------------------------------------------------------- empty frames
// 10 frames a second, 192x108 grey. Detail = mean absolute Laplacian over the centre band
// (rows 12% to 85%), so a section tag or a caption alone still counts as empty.
const W = 192;
const H = 108;
const SAMPLE_FPS = 10;
const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', `fps=${SAMPLE_FPS},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], {maxBuffer: 1 << 30});
const raw = dec.stdout ?? Buffer.alloc(0);
const n = Math.floor(raw.length / (W * H));
const wantFrames = Math.floor(duration * SAMPLE_FPS);
if (dec.status !== 0 || n === 0 || n < wantFrames * 0.95) add('decode', 'FAIL', `decoded ${n} of about ${wantFrames} sampled frames${dec.status !== 0 ? `; ffmpeg: ${(dec.stderr?.toString() ?? '').trim().slice(-200)}` : ''}`);
const detail = new Float64Array(n);
const y0 = Math.round(H * 0.12);
const y1 = Math.round(H * 0.85);
for (let f = 0; f < n; f++) {
  const o = f * W * H;
  let sum = 0;
  let cnt = 0;
  for (let y = Math.max(1, y0); y < Math.min(H - 1, y1); y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = o + y * W + x;
      const lap = 4 * raw[i] - raw[i - 1] - raw[i + 1] - raw[i - W] - raw[i + W];
      sum += Math.abs(lap);
      cnt++;
    }
  }
  detail[f] = sum / cnt;
}
const empty = (f) => detail[f] < DETAIL;
const stretches = [];
for (let f = 0; f < n; ) {
  if (!empty(f)) {
    f++;
    continue;
  }
  let g = f;
  while (g < n && empty(g)) g++;
  stretches.push([f / SAMPLE_FPS, g / SAMPLE_FPS]);
  f = g;
}
const long = stretches.filter(([a, b]) => b - a >= blankSeconds - 1e-6);
if (n === 0) add('empty frames', 'FAIL', 'no frames decoded, so nothing was checked');
else if (long.length) add('empty frames', 'FAIL', `background only for ${blankSeconds} s or more at ${long.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)} s`).join(', ')}`);
else add('empty frames', 'PASS', `no stretch of ${blankSeconds} s or more with background only (shorter: ${stretches.length ? stretches.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)} s`).join(', ') : 'none'})`);

if (n > 0) {
  if (empty(0)) add('poster frame', 'FAIL', 'frame 0 is background only; it is the poster a player shows before play. Draw the title card or the first card complete at frame 0');
  else add('poster frame', 'PASS', 'frame 0 has content');
}

// ---------------------------------------------------------------- frozen picture
{
  const fz = spawnSync('ffmpeg', ['-v', 'info', '-i', video, '-vf', `freezedetect=n=0.0005:d=${FREEZE_WARN}`, '-map', '0:v:0', '-f', 'null', '-'], {encoding: 'utf8', maxBuffer: 1 << 26});
  const log = `${fz.stderr ?? ''}`;
  const starts = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const durs = [...log.matchAll(/freeze_duration: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = starts.map((a, i) => a + (durs[i] ?? duration - a));
  const still = starts.map((a, i) => [a, ends[i]]);
  const tooLong = still.filter(([a, b]) => b - a >= FREEZE_FAIL);
  const list = (xs) => xs.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)} s`).join(', ');
  if (fz.status !== 0) add('frozen picture', 'WARN', 'freezedetect did not run');
  else if (tooLong.length) add('frozen picture', 'FAIL', `picture still for ${FREEZE_FAIL} s or more at ${list(tooLong)}${still.length > tooLong.length ? `; ${FREEZE_WARN} s or more at ${list(still.filter((x) => !tooLong.includes(x)))}` : ''}`);
  else if (still.length) add('frozen picture', 'WARN', `picture still for ${FREEZE_WARN} s or more at ${list(still)}`);
  else add('frozen picture', 'PASS', `no still stretch of ${FREEZE_WARN} s or more`);
}

if (timing && n > 1) {
  const differs = (f, g) => {
    let count = 0;
    const a = f * W * H;
    const b = g * W * H;
    for (let i = 0; i < W * H; i++) if (Math.abs(raw[b + i] - raw[a + i]) > 32) count++;
    return count;
  };
  const short = [];
  for (const id of timing.order.slice(0, -1)) {
    const start = timing.scenes[id].offset;
    const end = start + timing.scenes[id].length;
    const f0 = Math.ceil((start + 0.7) * SAMPLE_FPS);
    const fin = Math.min(n - 1, Math.floor(end * SAMPLE_FPS) - 2);
    let last = f0;
    for (let f = f0; f < fin; f++) if (differs(f, fin) > CHANGE) last = f + 1;
    const settled = end - last / SAMPLE_FPS;
    if (settled < SETTLE) short.push(`${id} (${settled.toFixed(1)} s)`);
  }
  if (short.length) add('last reveal', 'WARN', `the picture last changes less than ${SETTLE} s before the cut in: ${short.join(', ')}. Bring the last reveal in on an earlier word, or lengthen the tail`);
  else add('last reveal', 'PASS', `every scene's final picture stays at least ${SETTLE} s before the cut`);
}

if (timing) {
  const late = [];
  for (const id of timing.order) {
    const start = timing.scenes[id].offset;
    const bad = [];
    for (let f = Math.max(0, Math.round((start - 0.1) * SAMPLE_FPS)); f <= Math.round((start + 0.3) * SAMPLE_FPS); f++) {
      if (f >= n) {
        bad.push('not in the file');
        break;
      }
      if (empty(f)) bad.push(`${(f / SAMPLE_FPS).toFixed(1)} s`);
    }
    if (bad.length) late.push(`${id} (${bad.join(', ')})`);
  }
  if (late.length) add('scene starts', 'FAIL', `background only within 0.1 s before to 0.3 s after the start of: ${late.join('; ')}`);
  else add('scene starts', 'PASS', `every frame from 0.1 s before to 0.3 s after each scene start has content (${timing.order.length} scenes)`);
  if (!timing.placeholder) {
    const voiced = timing.order.filter((id) => (timing.scenes[id].words ?? []).length);
    const gaps = [];
    for (let i = 0; i + 1 < voiced.length; i++) {
      const a = timing.scenes[voiced[i]];
      const b = timing.scenes[voiced[i + 1]];
      if (voiced[i + 1] === timing.order.at(-1)) continue;
      const g = b.offset + b.words[0].s - (a.offset + a.words.at(-1).e);
      if (g > MAX_GAP) gaps.push(`${voiced[i]} to ${voiced[i + 1]}: ${g.toFixed(2)} s`);
    }
    if (gaps.length) add('silence between scenes', 'FAIL', `over ${MAX_GAP} s from the last word to the next scene's first word: ${gaps.join(', ')}. Shorten the tail; the screen is already on view while it is narrated`);
    else add('silence between scenes', 'PASS', `every gap between scenes is ${MAX_GAP} s or less`);
  }
  const expected = timing.order.reduce((a, id) => a + timing.scenes[id].length, 0);
  if (Math.abs(expected - duration) > 0.1) add('length', 'FAIL', `timing.json adds up to ${expected.toFixed(2)} s; the file is ${duration.toFixed(2)} s. Was it rendered from this timing?`);
  else add('length', 'PASS', `${duration.toFixed(2)} s, as the timing says`);
}

// ---------------------------------------------------------------- loudness
const voiced = timing && !timing.placeholder;
if (!hasAudio) add('loudness', voiced ? 'FAIL' : 'WARN', 'no audio stream');
else if (timing?.placeholder) add('loudness', 'WARN', 'placeholder audio build (no voice); loudness is checked on a voiced build');
else {
  if (timing?.voice_engines?.includes('say')) add('voice', 'INFO', 'the voice is the macOS say placeholder; not for a film anyone outside the team sees');
  const m = measureLoudness(video, {I: target});
  const I = Number(m.input_i);
  const TP = Number(m.input_tp);
  if (!Number.isFinite(I) || I < -60) add('loudness', voiced ? 'FAIL' : 'WARN', `silent or nearly silent (${m.input_i} LUFS)${voiced ? ' although the timing is from a voiced build' : ': placeholder audio?'}`);
  else {
    const ok = Math.abs(I - target) <= 1 && TP <= -1.0;
    add('loudness', ok ? 'PASS' : 'FAIL', `${I.toFixed(1)} LUFS integrated (target ${target} ±1), true peak ${TP.toFixed(1)} dBTP (max -1.0), range ${Number(m.input_lra).toFixed(1)} LU`);
  }
}

// ---------------------------------------------------------------- size
if (args['max-mb']) {
  const max = Number(args['max-mb']);
  if (!Number.isFinite(max) || max <= 0) die(`--max-mb must be a positive number, not ${JSON.stringify(args['max-mb'])}`);
  add('size', sizeMb <= max ? 'PASS' : 'FAIL', `${sizeMb.toFixed(1)} MB (limit ${max} MB)`);
}

// ---------------------------------------------------------------- narration order (Whisper)
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
const lcs = (a, b) => {
  const dp = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length];
};
const similarity = (want, got) => {
  const a = norm(want);
  const b = norm(got);
  return a.length + b.length ? (2 * lcs(a, b)) / (a.length + b.length) : 1;
};

if (args.whisper) {
  if (!narration) die('--whisper needs --narration');
  if (!hasAudio) die('--whisper: the file has no audio');
  const bin = process.env.WHISPER_BIN || have('mlx_whisper') || have('whisper');
  if (!bin) add('narration order', 'WARN', 'no Whisper found (set WHISPER_BIN, or install mlx-whisper or openai-whisper); skipped');
  else {
    const isMlx = path.basename(bin).includes('mlx');
    const model = process.env.WHISPER_MODEL || (isMlx ? 'mlx-community/whisper-large-v3-turbo' : 'turbo');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-whisper-'));
    const pieces = [];
    const spokenScenes = narration.scenes.filter((s) => s.sentences.length);
    const missing = timing ? spokenScenes.filter((s) => !timing.scenes[s.id]).map((s) => s.id) : [];
    if (missing.length) add('narration order', 'FAIL', `narrated scene(s) ${missing.join(', ')} are not in the timing; is this the narration the film was built from?`);
    if (timing) {
      for (const s of spokenScenes) {
        const d = timing.scenes[s.id];
        if (!d) continue;
        const f = path.join(tmp, `${s.id}.wav`);
        ffmpeg(['-ss', String(d.offset), '-t', String(d.length), '-i', video, '-vn', '-ac', '1', '-ar', '16000', f]);
        pieces.push({id: s.id, file: f, want: s.sentences.map((x) => x.text).join(' ')});
      }
    } else {
      const f = path.join(tmp, 'all.wav');
      ffmpeg(['-i', video, '-vn', '-ac', '1', '-ar', '16000', f]);
      pieces.push({id: 'whole film', file: f, want: spokenScenes.flatMap((s) => s.sentences.map((x) => x.text)).join(' ')});
    }
    const flags = isMlx ? ['--model', model, '--output-dir', tmp, '--output-format', 'json', '--language', 'en', '--verbose', 'False'] : ['--model', model, '--output_dir', tmp, '--output_format', 'json', '--language', 'en', '--verbose', 'False'];
    // One call per file: some mlx_whisper versions write only the first output when given several.
    const rows = [];
    let failure = null;
    for (const p of pieces) {
      const r = spawnSync(bin, [p.file, ...flags], {encoding: 'utf8', maxBuffer: 1 << 28});
      const jf = path.join(tmp, `${path.basename(p.file, '.wav')}.json`);
      if (r.status !== 0 || !fs.existsSync(jf)) {
        failure = `Whisper failed on ${p.id}: ${(r.stderr || '').slice(-300)}`;
        break;
      }
      const got = (JSON.parse(fs.readFileSync(jf, 'utf8')).text ?? '').trim();
      rows.push({scene: p.id, similarity: +similarity(p.want, got).toFixed(2), heard: got, script: p.want});
    }
    if (failure) add('narration order', 'FAIL', failure);
    else if (!rows.length) add('narration order', 'FAIL', 'no sentence was compared');
    else {
      fs.writeFileSync(path.join(out, 'whisper.json'), JSON.stringify(rows, null, 1));
      const worst = Math.min(...rows.map((x) => x.similarity));
      const bad = rows.filter((x) => x.similarity < 0.8);
      add('narration order', bad.length ? 'FAIL' : worst < 0.9 ? 'WARN' : 'PASS', `${rows.length} part(s), lowest word-order similarity ${worst.toFixed(2)}${bad.length ? `; below 0.8: ${bad.map((x) => x.scene).join(', ')}` : ''} (details in ${rel(path.join(out, 'whisper.json'))})`);
    }
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}

// ---------------------------------------------------------------- report
const failed = results.filter((r) => r.status === 'FAIL').length;
const md = [
  `# QA report: ${path.basename(video)}`,
  '',
  `Checked ${new Date().toISOString()} by qa.mjs. ${failed ? `${failed} check(s) failed.` : 'No check failed.'}`,
  '',
  '| Check | Result | Detail |',
  '|---|---|---|',
  ...results.map((r) => `| ${r.check} | ${r.status} | ${r.detail.replace(/\|/g, '\\|')} |`),
  '',
  'Still to do by eye: read every contact sheet; look for dates, emails, ids, IP addresses, real names, and lab, test, mock or demo wording on screen; check that vendor cards are as large and legible as the product screens.',
  '',
];
fs.writeFileSync(path.join(out, 'qa-report.md'), md.join('\n'));
fs.writeFileSync(path.join(out, 'qa.json'), JSON.stringify({video, duration, sizeMb, results, detail_threshold: DETAIL, empty_stretches: stretches}, null, 1));
console.log(`report: ${rel(path.join(out, 'qa-report.md'))}`);
process.exit(failed ? 1 : 0);
