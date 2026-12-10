#!/usr/bin/env node
// Narration takes, one request per sentence.
//
//   node voice.mjs --narration narration.json --voice-dir voice --take t1 [--scenes s01,s03]
//                  [--engine elevenlabs|say] [--dry-run] [--budget 6000] [--env-file .env]
//
// ElevenLabs (default): model and voice settings come from narration.json "voice". The key is
// read from ELEVENLABS_API_KEY, or from --env-file, and is never printed or stored. Each
// sentence is its own request, so the pause after it can be any length (Eleven v4 ignores break
// tags and the speed setting). `previous_request_ids` carries up to three earlier sentences, so
// the voice stays continuous; ids older than two hours are dropped, as the API requires.
//
// say (macOS only): a placeholder voice from the system `say` command, with estimated word
// times. Use it to time a storyboard and test the pipeline without an ElevenLabs key.
//
// Takes are never overwritten: an existing take is reused, and a new take needs a new --take
// name. Every request is logged with its character count in <voice-dir>/usage.log.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {decode, die, ensureDir, estimateWords, ffmpeg, have, loadNarration, parseArgs, rel, spoken, SR, takeName, wordsFromAlignment} from './lib/media.mjs';

const args = parseArgs(process.argv.slice(2), {flags: ['dry-run']});
if (!args.narration || !args['voice-dir'] || !args.take) die('usage: voice.mjs --narration narration.json --voice-dir voice --take t1 [--scenes s01,s02] [--engine elevenlabs|say] [--dry-run] [--budget N] [--env-file .env]');
const narration = loadNarration(args.narration);
const dir = ensureDir(path.resolve(args['voice-dir']));
const engine = args.engine ?? 'elevenlabs';
const only = args.scenes ? new Set(String(args.scenes).split(',')) : null;
const scenes = narration.scenes.filter((s) => !only || only.has(s.id));
const say = narration.say ?? {};

// ---------------------------------------------------------------- plan and budget
const todo = [];
for (const s of scenes) {
  s.sentences.forEach((x, i) => {
    const name = takeName(s.id, i, x.take ?? args.take);
    const text = spoken(x.say ?? x.text, say);
    todo.push({scene: s.id, i, name, text, exists: ['mp3', 'wav'].some((e) => fs.existsSync(path.join(dir, `${name}.${e}`)))});
  });
}
const newChars = todo.filter((x) => !x.exists).reduce((a, x) => a + x.text.length, 0);
console.log(`${todo.length} sentences, ${todo.filter((x) => !x.exists).length} new, ${newChars} characters to send (${engine})`);
if (args.budget && newChars > Number(args.budget)) die(`${newChars} characters is over the budget of ${args.budget}`);
if (args['dry-run']) {
  for (const x of todo) console.log(`${x.exists ? 'keep' : 'new '} ${x.name} ${x.text.length} chars: ${x.text}`);
  process.exit(0);
}

const log = (line) => fs.appendFileSync(path.join(dir, 'usage.log'), `${new Date().toISOString()} ${line}\n`);

// ---------------------------------------------------------------- engines
function readKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  if (args['env-file']) {
    const m = fs.readFileSync(args['env-file'], 'utf8').match(/^ELEVENLABS_API_KEY=(.*)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  return null;
}

async function elevenlabs(x, prev) {
  const v = narration.voice ?? {};
  if (!v.voice_id) die('narration.json "voice.voice_id" is not set');
  const key = readKey();
  if (!key) die('ELEVENLABS_API_KEY is not set (or use --env-file). The key is read, never printed.');
  const model = v.model ?? 'eleven_v4';
  const format = v.format ?? 'mp3_44100_192';
  const settings = {stability: 0.75, similarity_boost: 0.75, style: 0, use_speaker_boost: true, ...(v.settings ?? {})};
  const body = {text: x.text, model_id: model, voice_settings: settings, seed: v.seed ?? 365, apply_text_normalization: v.normalization ?? 'on', ...(prev.length ? {previous_request_ids: prev} : {})};
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice_id}/with-timestamps?output_format=${format}`, {method: 'POST', headers: {'xi-api-key': key, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const cost = r.headers.get('character-cost');
  if (!r.ok) {
    const t = await r.text();
    log(`${x.name} FAILED ${r.status} chars=${x.text.length} cost=${cost}`);
    die(`ElevenLabs ${r.status}: ${t.slice(0, 300)}`);
  }
  const j = await r.json();
  const rid = r.headers.get('request-id');
  const audio = path.join(dir, `${x.name}.mp3`);
  fs.writeFileSync(audio, Buffer.from(j.audio_base64, 'base64'));
  const meta = {scene: x.scene, sentence: x.i + 1, take: x.name, text: x.text, engine: 'elevenlabs', model, voice: v.voice_id, settings, seed: body.seed, format, previous_request_ids: prev, chars: x.text.length, char_cost: cost, request_id: rid, created_at: new Date().toISOString(), words: wordsFromAlignment(j.alignment), alignment: j.alignment};
  fs.writeFileSync(path.join(dir, `${x.name}.json`), JSON.stringify(meta, null, 1));
  log(`${x.name} ${model} OK chars=${x.text.length} cost=${cost} request_id=${rid}`);
  return rid;
}

function sayEngine(x) {
  if (!have('say')) die('the say engine needs macOS `say`');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-say-'));
  const aiff = path.join(tmp, 'take.aiff');
  const voice = narration.placeholder_voice ? ['-v', narration.placeholder_voice] : [];
  const r = spawnSync('say', [...voice, '-r', '165', '-o', aiff, x.text]);
  if (r.status !== 0) die(`say failed: ${r.stderr}`);
  // Trim to about 0.1 s of silence at each edge, like an ElevenLabs sentence file.
  const raw = decode(aiff);
  const thr = 0.01;
  let a = 0;
  let b = raw.length - 1;
  while (a < raw.length && Math.abs(raw[a]) < thr) a++;
  while (b > a && Math.abs(raw[b]) < thr) b--;
  const edge = Math.round(0.1 * SR);
  const start = Math.max(0, a - edge);
  const end = Math.min(raw.length, b + edge);
  const wav = path.join(dir, `${x.name}.wav`);
  ffmpeg(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', wav], {input: Buffer.from(raw.slice(start, end).buffer)});
  const lead = (a - start) / SR;
  const span = (b - a) / SR;
  const meta = {scene: x.scene, sentence: x.i + 1, take: x.name, text: x.text, engine: 'say', note: 'placeholder voice; word times are estimated', chars: x.text.length, created_at: new Date().toISOString(), words: estimateWords(x.text, {start: lead, span})};
  fs.writeFileSync(path.join(dir, `${x.name}.json`), JSON.stringify(meta, null, 1));
  fs.rmSync(tmp, {recursive: true, force: true});
  log(`${x.name} say OK chars=${x.text.length}`);
  return null;
}

// ---------------------------------------------------------------- run, in narration order
const TWO_HOURS = 2 * 3600 * 1000;
let prev = [];
for (const x of todo) {
  if (x.exists) {
    console.log(`keep ${x.name}`);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, `${x.name}.json`), 'utf8'));
    if (meta.request_id && Date.now() - Date.parse(meta.created_at ?? 0) < TWO_HOURS) prev.push(meta.request_id);
    continue;
  }
  const rid = engine === 'say' ? sayEngine(x) : await elevenlabs(x, prev.slice(-3));
  if (rid) prev.push(rid);
  console.log(`made ${rel(path.join(dir, x.name))}`);
}
