#!/usr/bin/env node
// Narration takes, one request per sentence.
//
//   node voice.mjs --narration narration.json --voice-dir voice --take t1 [--scenes s01,s03]
//                  [--engine elevenlabs|say] [--dry-run] [--budget 6000] [--env-file .env]
//
// ElevenLabs (default): model and voice settings come from narration.json "voice". The key is
// read from ELEVENLABS_API_KEY, or from --env-file, and is never printed or stored. Each
// sentence is its own request, so the pause after it can be any length (Eleven v4 ignores break
// tags and the speed setting). `previous_request_ids` carries up to three earlier sentences in
// narration order, so the voice stays continuous; ids older than two hours are dropped, as the
// API requires. Only MP3 output formats are accepted.
//
// say (macOS only): a placeholder voice from the system `say` command, with estimated word
// times. Use it to time a storyboard and test the pipeline without an ElevenLabs key.
//
// Takes are never overwritten. A take is complete when both its audio and its .json exist; the
// .json is written last. An existing take is reused only when it was made by the same engine and
// voice from the same text; otherwise the run stops and asks for a new take name. Every request
// is logged with its character count in <voice-dir>/usage.log.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {decode, die, ensureDir, estimateWords, ffmpeg, have, loadNarration, parseArgs, rel, spoken, SR, takeName, wordsFromAlignment, writeAtomic} from './lib/media.mjs';

const ENGINES = ['elevenlabs', 'say'];
const args = parseArgs(process.argv.slice(2), {flags: ['dry-run']});
if (!args.narration || !args['voice-dir'] || !args.take || args.take === true) die('usage: voice.mjs --narration narration.json --voice-dir voice --take t1 [--scenes s01,s02] [--engine elevenlabs|say] [--dry-run] [--budget N] [--env-file .env]');
if (!/^[A-Za-z0-9_-]+$/.test(args.take)) die(`--take ${JSON.stringify(args.take)} may use only letters, digits, - and _`);
const engine = args.engine ?? 'elevenlabs';
if (!ENGINES.includes(engine)) die(`--engine must be exactly one of ${ENGINES.join(', ')}, not ${JSON.stringify(engine)}`);
let budget = null;
if (args.budget !== undefined) {
  budget = Number(args.budget);
  if (args.budget === true || !Number.isInteger(budget) || budget < 0) die(`--budget must be a whole number of characters, not ${JSON.stringify(args.budget)}`);
}
const narration = loadNarration(args.narration);
const dir = ensureDir(path.resolve(args['voice-dir']));
let only = null;
if (args.scenes !== undefined) {
  if (args.scenes === true) die('--scenes needs a list of scene ids, for example --scenes s01,s03');
  only = new Set(String(args.scenes).split(',').map((x) => x.trim()).filter(Boolean));
  const known = new Set(narration.scenes.map((s) => s.id));
  const unknown = [...only].filter((id) => !known.has(id));
  if (unknown.length) die(`--scenes: no scene ${unknown.join(', ')} in ${args.narration} (scenes: ${[...known].join(', ')})`);
}
const say = narration.say ?? {};
const v = narration.voice ?? {};
const model = v.model ?? 'eleven_v4';
const format = v.format ?? 'mp3_44100_128';
const sayRate = Number(narration.placeholder_rate ?? 152);
const voiceKey = engine === 'say' ? `say:${narration.placeholder_voice ?? 'default'}:${sayRate}` : `elevenlabs:${v.voice_id}:${model}`;
if (engine === 'elevenlabs' && !/^mp3_\d+_\d+$/.test(format)) die(`narration.json "voice.format" is ${JSON.stringify(format)}; only mp3_<rate>_<kbps> formats are supported (mp3_44100_128 on every plan, mp3_44100_192 from the Creator plan up)`);

// ---------------------------------------------------------------- plan and budget
// Every sentence of the film, in narration order: unselected ones are never sent, but their
// existing takes still supply request ids, so a later sentence stitches to the one before it.
const todo = [];
const problems = [];
for (const s of narration.scenes) {
  s.sentences.forEach((x, i) => {
    const name = takeName(s.id, i, x.take ?? args.take);
    const text = spoken(x.say ?? x.text, say);
    const json = path.join(dir, `${name}.json`);
    const audio = ['mp3', 'wav'].map((e) => path.join(dir, `${name}.${e}`)).find((f) => fs.existsSync(f));
    const selected = !only || only.has(s.id);
    let state = 'new';
    let meta = null;
    if (audio && fs.existsSync(json)) {
      meta = JSON.parse(fs.readFileSync(json, 'utf8'));
      state = 'keep';
      if (selected) {
        const why = [];
        if (meta.engine !== engine) why.push(`made with ${meta.engine}, this run uses ${engine}`);
        if (meta.voice_key && meta.voice_key !== voiceKey) why.push(`voice ${meta.voice_key}, this run uses ${voiceKey}`);
        if (meta.text !== text) why.push(`text was "${meta.text}", now "${text}"`);
        if (why.length) problems.push(`${name}: ${why.join('; ')}`);
      }
    } else if (audio || fs.existsSync(json)) {
      problems.push(`${name}: incomplete take (${audio ? 'audio without .json' : '.json without audio'}); move it out of ${rel(dir)} and run again`);
    }
    todo.push({scene: s.id, i, name, text, selected, state, meta});
  });
}
if (problems.length) die(`these takes cannot be reused; give the sentence a new "take" name in the narration, or use a new --take:\n  ${problems.join('\n  ')}`);
const send = todo.filter((x) => x.selected && x.state === 'new');
const newChars = send.reduce((a, x) => a + x.text.length, 0);
console.log(`${todo.filter((x) => x.selected).length} sentences, ${send.length} new, ${newChars} characters to send (${engine})`);
if (budget !== null && newChars > budget) die(`${newChars} characters is over the budget of ${budget}`);
if (args['dry-run']) {
  for (const x of todo.filter((y) => y.selected)) console.log(`${x.state === 'keep' ? 'keep' : 'new '} ${x.name} ${x.text.length} chars: ${x.text}`);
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
  if (!v.voice_id || v.voice_id === 'SET-YOUR-VOICE-ID') die('narration.json "voice.voice_id" is not set');
  const key = readKey();
  if (!key) die('ELEVENLABS_API_KEY is not set (or use --env-file). The key is read, never printed.');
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
  if (!j.audio_base64) {
    log(`${x.name} FAILED no audio chars=${x.text.length} cost=${cost} request_id=${rid}`);
    die(`ElevenLabs returned no audio for ${x.name}`);
  }
  const audio = path.join(dir, `${x.name}.mp3`);
  writeAtomic(audio, Buffer.from(j.audio_base64, 'base64'));
  // Word times from the alignment; when the response has none, estimate them over the take.
  let words = wordsFromAlignment(j.alignment) ?? wordsFromAlignment(j.normalized_alignment);
  let estimated = false;
  if (!words) {
    const dur = decode(audio).length / SR;
    words = estimateWords(x.text, {start: 0.1, span: Math.max(0.1, dur - 0.2)});
    estimated = true;
  }
  const meta = {scene: x.scene, sentence: x.i + 1, take: x.name, text: x.text, engine: 'elevenlabs', voice_key: voiceKey, model, voice: v.voice_id, settings, seed: body.seed, format, previous_request_ids: prev, chars: x.text.length, char_cost: cost, request_id: rid, created_at: new Date().toISOString(), words, words_estimated: estimated, alignment: j.alignment ?? null};
  writeAtomic(path.join(dir, `${x.name}.json`), JSON.stringify(meta, null, 1));
  log(`${x.name} ${model} OK chars=${x.text.length} cost=${cost} request_id=${rid}${estimated ? ' (no alignment; word times estimated)' : ''}`);
  return rid;
}

function sayEngine(x) {
  if (!have('say')) die('the say engine needs macOS `say`');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-say-'));
  const aiff = path.join(tmp, 'take.aiff');
  const voice = narration.placeholder_voice ? ['-v', narration.placeholder_voice] : [];
  const r = spawnSync('say', [...voice, '-r', String(sayRate), '-o', aiff, x.text]);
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
  const part = path.join(tmp, 'take.wav');
  ffmpeg(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', part], {input: Buffer.from(raw.slice(start, end).buffer)});
  fs.copyFileSync(part, `${wav}.part-${process.pid}`);
  fs.renameSync(`${wav}.part-${process.pid}`, wav);
  const lead = (a - start) / SR;
  const span = (b - a) / SR;
  const meta = {scene: x.scene, sentence: x.i + 1, take: x.name, text: x.text, engine: 'say', voice_key: voiceKey, note: 'placeholder voice; word times are estimated', chars: x.text.length, created_at: new Date().toISOString(), words: estimateWords(x.text, {start: lead, span}), words_estimated: true};
  writeAtomic(path.join(dir, `${x.name}.json`), JSON.stringify(meta, null, 1));
  fs.rmSync(tmp, {recursive: true, force: true});
  log(`${x.name} say OK chars=${x.text.length}`);
  return null;
}

// ---------------------------------------------------------------- run, in narration order
const TWO_HOURS = 2 * 3600 * 1000;
const prev = [];
for (const x of todo) {
  if (x.state === 'keep') {
    if (x.selected) console.log(`keep ${x.name}`);
    if (x.meta.request_id && Date.now() - Date.parse(x.meta.created_at ?? 0) < TWO_HOURS) prev.push(x.meta.request_id);
    continue;
  }
  if (!x.selected) continue;
  const rid = engine === 'say' ? sayEngine(x) : await elevenlabs(x, prev.slice(-3));
  if (rid) prev.push(rid);
  console.log(`made ${rel(path.join(dir, x.name))}`);
}
