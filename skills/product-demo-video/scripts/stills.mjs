#!/usr/bin/env node
// Stills of chosen scenes at the moments that matter, before any full render.
//
//   node stills.mjs --project remotion --timing audio/v1/timing.json --out qa/r1 [--scenes s01,s03] [--every 1.5]
//
// For each scene: 0.2 s (the first element must be on screen by then), 0.8 s into every
// sentence, the middle of every pause, every `--every` seconds, and 0.2 s before the end.
// Writes <out>/<scene>-<seconds>.png, a contact sheet per scene (<out>/sheet-<scene>.png, tiles
// left to right in time order) and <out>/stills.txt with the time of each tile.
// Refuses an --out folder that is not empty: an earlier round's bundle would show old source.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {FPS, die, ensureDir, ffmpeg, parseArgs, positive, readJson, rel} from './lib/media.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args.project || !args.timing || !args.out) die('usage: stills.mjs --project remotion --timing audio/v1/timing.json --out qa/r1 [--scenes s01,s02] [--every 1.5]');
const project = path.resolve(args.project);
const timing = readJson(path.resolve(args.timing));
// A folder from an earlier round holds that round's bundle, so its stills would show the old
// source: refuse it instead of reusing the bundle.
if (fs.existsSync(path.resolve(args.out)) && fs.readdirSync(path.resolve(args.out)).length) die(`${args.out} already holds an earlier round; use a new --out`);
const out = ensureDir(path.resolve(args.out));
const every = positive(args.every ?? 1.5, 'every');
const scenes = args.scenes ? String(args.scenes).split(',') : timing.order;

const bundle = path.join(out, '.bundle');
if (!fs.existsSync(bundle)) {
  const r = spawnSync('npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', bundle, '--log=error'], {cwd: project, stdio: 'inherit'});
  if (r.status !== 0) die('remotion bundle failed');
}

const lines = [];
for (const id of scenes) {
  const d = timing.scenes[id];
  if (!d) die(`no scene ${id} in ${args.timing}`);
  const props = path.join(out, `props-${id}.json`);
  fs.writeFileSync(props, JSON.stringify({timing, scene: id, showCaptions: true, audio: null}));
  const ts = [0.2, d.length - 0.2];
  d.segments.forEach((g, i) => {
    ts.push(g.s + 0.8);
    const next = d.segments[i + 1]?.s ?? d.length;
    ts.push((g.e + next) / 2);
  });
  for (let x = every; x < d.length; x += every) ts.push(x);
  const times = [...new Set(ts.filter((x) => x >= 0 && x < d.length).map((x) => Math.round(x * 10) / 10))].sort((a, b) => a - b);
  const files = [];
  for (const sec of times) {
    const file = path.join(out, `${id}-${sec.toFixed(1)}.png`);
    files.push(file);
    if (fs.existsSync(file)) continue;
    const r = spawnSync('npx', ['remotion', 'still', bundle, 'Scene', file, `--frame=${Math.min(Math.round(sec * FPS), Math.round(d.length * FPS) - 1)}`, `--props=${props}`, '--log=error'], {cwd: project, encoding: 'utf8'});
    if (r.status !== 0) die(`still ${id} at ${sec}s failed:\n${r.stderr || r.stdout}`);
  }
  // contact sheet: three across, tiles in time order
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-sheet-'));
  files.forEach((f, i) => fs.copyFileSync(f, path.join(tmp, `${String(i).padStart(3, '0')}.png`)));
  const rows = Math.ceil(files.length / 3);
  const sheet = path.join(out, `sheet-${id}.png`);
  if (!fs.existsSync(sheet)) ffmpeg(['-framerate', '1', '-i', path.join(tmp, '%03d.png'), '-vf', `scale=640:360,tile=3x${rows}:padding=6:color=white`, '-frames:v', '1', sheet]);
  fs.rmSync(tmp, {recursive: true, force: true});
  lines.push(`${id} (${d.length.toFixed(2)} s): ${times.map((x) => x.toFixed(1)).join(', ')}`);
  console.log(`${rel(sheet)}  ${files.length} stills`);
}
fs.appendFileSync(path.join(out, 'stills.txt'), lines.join('\n') + '\n');
