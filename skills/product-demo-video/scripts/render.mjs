#!/usr/bin/env node
// Renders a film version from one audio build.
//
//   node render.mjs --project remotion --audio audio/v1 --out renders/v1
//        [--scenes all|s01,s03] [--no-share] [--max-mb 24]
//
// Writes into --out, never overwriting a file that exists:
//   master.mp4                     captions and the music mix
//   master-nocap-voice.mp4         no captions, voice only: raw material for other cuts
//   scene-<id>.mp4                 each scene alone, with --scenes
//   master-share-1600.mp4          share copy under --max-mb (unless --no-share)
//   source/                        a copy of the project's src/ as rendered
//   props-*.json                   the exact props each render used
// The audio build's files are copied into <project>/public/audio/<build>/ so Remotion can
// serve them; the timing goes in as props, so no source file changes between versions.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {die, ensureDir, parseArgs, readJson, rel} from './lib/media.mjs';
import {shareCopy} from './share.mjs';

const args = parseArgs(process.argv.slice(2), {flags: ['no-share']});
if (!args.project || !args.audio || !args.out) die('usage: render.mjs --project remotion --audio audio/v1 --out renders/v1 [--scenes all|s01,s02] [--no-share]');
const project = path.resolve(args.project);
const audioDir = path.resolve(args.audio);
const out = ensureDir(path.resolve(args.out));
const build = path.basename(audioDir);
const timing = readJson(path.join(audioDir, 'timing.json'));

// audio into public/
const pub = ensureDir(path.join(project, 'public', 'audio', build));
for (const f of fs.readdirSync(audioDir).filter((x) => /-(mix|voice)\.wav$/.test(x))) {
  const dst = path.join(pub, f);
  if (!fs.existsSync(dst)) fs.copyFileSync(path.join(audioDir, f), dst);
}

// source snapshot: what this version was rendered from
const snap = path.join(out, 'source');
if (!fs.existsSync(snap)) fs.cpSync(path.join(project, 'src'), snap, {recursive: true});

// a fresh bundle for every run, so a render never comes from stale source (.bundles/ is ignored by git)
const bundle = path.join(project, '.bundles', `${path.basename(out)}-${Date.now()}`);
{
  const r = spawnSync('npx', ['remotion', 'bundle', 'src/index.ts', '--out-dir', bundle, '--log=error'], {cwd: project, stdio: 'inherit'});
  if (r.status !== 0) die('remotion bundle failed');
}

function render(comp, file, props) {
  const dst = path.join(out, file);
  if (fs.existsSync(dst)) {
    console.log(`keep ${rel(dst)}`);
    return dst;
  }
  const propsFile = path.join(out, `props-${file.replace(/\.mp4$/, '')}.json`);
  fs.writeFileSync(propsFile, JSON.stringify(props));
  const t0 = Date.now();
  const r = spawnSync('npx', ['remotion', 'render', bundle, comp, dst, `--props=${propsFile}`, '--log=error'], {cwd: project, stdio: 'inherit'});
  if (r.status !== 0) die(`render of ${file} failed`);
  console.log(`rendered ${rel(dst)} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return dst;
}

const a = (name) => `audio/${build}/${name}`;
const master = render('Master', 'master.mp4', {timing, showCaptions: true, audio: a('master-mix.wav')});
render('Master', 'master-nocap-voice.mp4', {timing, showCaptions: false, audio: a('master-voice.wav')});
if (args.scenes) {
  const ids = args.scenes === 'all' || args.scenes === true ? timing.order : String(args.scenes).split(',');
  for (const id of ids) render('Scene', `scene-${id}.mp4`, {timing, scene: id, showCaptions: true, audio: a(`${id}-mix.wav`)});
}
if (!args['no-share']) shareCopy(master, {maxMb: Number(args['max-mb'] ?? 24), width: 1600, out: path.join(out, 'master-share-1600.mp4')});
