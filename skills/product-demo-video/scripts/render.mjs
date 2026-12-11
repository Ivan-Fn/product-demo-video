#!/usr/bin/env node
// Renders a film version from one audio build.
//
//   node render.mjs --project remotion --audio audio/v1 --out renders/v1 --name acme-vendor-breach
//        [--scenes all|s01,s03] [--no-share] [--max-mb 24]
//
// --name is the film's topic in lowercase words joined by hyphens. Every film file is named
// <name>-<version>, where the version is --out's folder name, so a file sent on its own still
// says which film and which version it is ("master-share-1600.mp4" said neither).
// Writes into --out, never overwriting a file that exists:
//   <name>-<version>.mp4                   captions and the music mix (the master)
//   <name>-<version>-nocap-voice.mp4       no captions, voice only: raw material for other cuts
//   <name>-<version>-scene-<id>.mp4        each scene alone, with --scenes
//   <name>-<version>-share-1600.mp4        share copy under --max-mb (unless --no-share); share.mjs
//                                          is only for another size or another master
//   source/                        a copy of the project's src/ as rendered
//   props-*.json                   the exact props each render used
//   render.json                    the inputs this folder was rendered from
// The audio build's files are copied into <project>/public/audio/<build>-<hash>/, where the hash
// is taken over the build's timing and audio, so two builds with the same folder name never
// share files. The timing goes in as props, so no source file changes between versions.
//
// A rerun into the same --out resumes only when the project source and the audio build are
// unchanged (checked against render.json); otherwise it stops and asks for a new --out. Each
// file is rendered under a temporary name and renamed when complete.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {die, ensureDir, hashTree, parseArgs, readJson, rel, sha256} from './lib/media.mjs';
import {shareCopy} from './share.mjs';

const args = parseArgs(process.argv.slice(2), {flags: ['no-share']});
if (!args.project || !args.audio || !args.out || !args.name) die('usage: render.mjs --project remotion --audio audio/v1 --out renders/v1 --name <film-topic> [--scenes all|s01,s02] [--no-share]');
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(args.name))) die('--name is the film topic in lowercase words joined by hyphens, for example acme-vendor-breach');
const project = path.resolve(args.project);
const audioDir = path.resolve(args.audio);
if (!fs.existsSync(path.join(audioDir, 'timing.json'))) die(`${rel(audioDir)} has no timing.json; is it a finished audio build?`);
const timing = readJson(path.join(audioDir, 'timing.json'));
const audioFiles = fs.readdirSync(audioDir).filter((x) => /-(mix|voice)\.wav$/.test(x)).sort();
const audioHash = sha256(fs.readFileSync(path.join(audioDir, 'timing.json')), ...audioFiles.flatMap((f) => [f, {file: path.join(audioDir, f)}]));
const build = `${path.basename(audioDir)}-${audioHash.slice(0, 10)}`;
const sourceHash = hashTree(path.join(project, 'src'));

// one render folder, one set of inputs
const out = path.resolve(args.out);
const manifest = path.join(out, 'render.json');
const inputs = {audio: audioDir, audio_hash: audioHash, source_hash: sourceHash, name: String(args.name)};
const stem = `${args.name}-${path.basename(out)}`;
if (fs.existsSync(out) && fs.readdirSync(out).length) {
  if (!fs.existsSync(manifest)) die(`${rel(out)} already has files and no render.json; use a new --out`);
  const was = readJson(manifest);
  if (was.name !== undefined && was.name !== inputs.name) die(`${rel(out)} was rendered as ${was.name}; use the same --name or a new --out`);
  if (was.audio_hash !== audioHash || was.source_hash !== sourceHash) die(`${rel(out)} was rendered from ${was.audio_hash !== audioHash ? 'another audio build' : 'other source in src/'}; use a new --out so the two versions are not mixed`);
  console.log(`resuming ${rel(out)}: same source and audio`);
} else {
  ensureDir(out);
  fs.writeFileSync(manifest, JSON.stringify({...inputs, project, started_at: new Date().toISOString()}, null, 1));
}

// audio into public/
const pub = ensureDir(path.join(project, 'public', 'audio', build));
for (const f of audioFiles) {
  const dst = path.join(pub, f);
  if (!fs.existsSync(dst)) fs.copyFileSync(path.join(audioDir, f), dst);
}

// source snapshot: what this version was rendered from (same hash, so a resumed run matches it)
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
  const part = path.join(out, `${file.replace(/\.mp4$/, '')}.part.mp4`);
  fs.rmSync(part, {force: true});
  const t0 = Date.now();
  const r = spawnSync('npx', ['remotion', 'render', bundle, comp, part, `--props=${propsFile}`, '--log=error'], {cwd: project, stdio: 'inherit'});
  if (r.status !== 0) {
    fs.rmSync(part, {force: true});
    die(`render of ${file} failed`);
  }
  fs.renameSync(part, dst);
  console.log(`rendered ${rel(dst)} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  return dst;
}

const a = (name) => `audio/${build}/${name}`;
const master = render('Master', `${stem}.mp4`, {timing, showCaptions: true, audio: a('master-mix.wav')});
render('Master', `${stem}-nocap-voice.mp4`, {timing, showCaptions: false, audio: a('master-voice.wav')});
if (args.scenes) {
  const ids = args.scenes === 'all' || args.scenes === true ? timing.order : String(args.scenes).split(',');
  const unknown = ids.filter((id) => !timing.scenes[id]);
  if (unknown.length) die(`--scenes: no scene ${unknown.join(', ')} in ${rel(path.join(audioDir, 'timing.json'))}`);
  for (const id of ids) render('Scene', `${stem}-scene-${id}.mp4`, {timing, scene: id, showCaptions: true, audio: a(`${id}-mix.wav`)});
}
if (!args['no-share']) shareCopy(master, {maxMb: Number(args['max-mb'] ?? 24), width: 1600, out: path.join(out, `${stem}-share-1600.mp4`)});
