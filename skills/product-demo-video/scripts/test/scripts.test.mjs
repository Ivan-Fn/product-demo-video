// Checks for the pipeline scripts' guards. Run: node --test skills/product-demo-video/scripts/test/scripts.test.mjs
// Needs Node 20.19+ and ffmpeg. Makes no network request and needs no API key.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {SR, quietPoint, wordsFromAlignment} from '../lib/media.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = (name) => path.join(here, '..', name);
const run = (name, args, opts = {}) => spawnSync(process.execPath, [script(name), ...args], {encoding: 'utf8', ...opts});
const tmpdir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-check-'));
const narration = (dir, scenes, extra = {}) => {
  const f = path.join(dir, 'narration.json');
  fs.writeFileSync(f, JSON.stringify({voice: {voice_id: 'x'}, ...extra, scenes}));
  return f;
};
const one = [{id: 's01', sentences: ['One short line.']}];

test('quietPoint stays inside the gap, even a gap shorter than its window', () => {
  const x = new Float32Array(SR * 2).fill(0.5);
  const q = quietPoint(x, 1.0, 1.01);
  assert.ok(q.t >= 1.0 && q.t <= 1.01, `cut at ${q.t}`);
  const r = quietPoint(x, 1.0, 1.0);
  assert.equal(r.t, 1.0);
});

test('wordsFromAlignment returns null for a missing alignment', () => {
  assert.equal(wordsFromAlignment(null), null);
  assert.equal(wordsFromAlignment({characters: null}), null);
});

test('voice.mjs refuses an engine name that is not exact', () => {
  const d = tmpdir();
  const r = run('voice.mjs', ['--narration', narration(d, one), '--voice-dir', path.join(d, 'voice'), '--take', 't1', '--engine', 'Say', '--dry-run']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--engine must be exactly one of/);
});

test('voice.mjs refuses a budget that is not a number', () => {
  const d = tmpdir();
  const r = run('voice.mjs', ['--narration', narration(d, one), '--voice-dir', path.join(d, 'voice'), '--take', 't1', '--budget', 'invalid', '--dry-run']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--budget must be a whole number/);
});

test('voice.mjs refuses unknown --scenes ids', () => {
  const d = tmpdir();
  const r = run('voice.mjs', ['--narration', narration(d, one), '--voice-dir', path.join(d, 'voice'), '--take', 't1', '--scenes', 's99', '--dry-run']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no scene s99/);
});

test('voice.mjs will not reuse a say take for an ElevenLabs run, or a take for changed text', () => {
  const d = tmpdir();
  const voice = path.join(d, 'voice');
  fs.mkdirSync(voice);
  fs.writeFileSync(path.join(voice, 's01-01-t1.wav'), 'x');
  fs.writeFileSync(path.join(voice, 's01-01-t1.json'), JSON.stringify({engine: 'say', text: 'One short line.'}));
  const r = run('voice.mjs', ['--narration', narration(d, one), '--voice-dir', voice, '--take', 't1', '--dry-run']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /made with say, this run uses elevenlabs/);
  const r2 = run('voice.mjs', ['--narration', narration(d, [{id: 's01', sentences: ['A different line.']}]), '--voice-dir', voice, '--take', 't1', '--engine', 'say', '--dry-run']);
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /text was/);
});

test('voice.mjs reports an incomplete take instead of reusing it', () => {
  const d = tmpdir();
  const voice = path.join(d, 'voice');
  fs.mkdirSync(voice);
  fs.writeFileSync(path.join(voice, 's01-01-t1.mp3'), 'x');
  const r = run('voice.mjs', ['--narration', narration(d, one), '--voice-dir', voice, '--take', 't1', '--dry-run']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /incomplete take/);
});

test('voice.mjs refuses a PCM output format', () => {
  const d = tmpdir();
  const r = run('voice.mjs', ['--narration', narration(d, one, {voice: {voice_id: 'x', format: 'pcm_44100'}}), '--voice-dir', path.join(d, 'voice'), '--take', 't1', '--dry-run']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /only mp3_/);
});

test('scene ids that are reserved or unsafe as file names are refused', () => {
  const d = tmpdir();
  for (const id of ['master', '../x', 'a b']) {
    const r = run('assemble-audio.mjs', ['--narration', narration(d, [{id, sentences: ['A line.']}]), '--out', path.join(d, 'audio', 'p1'), '--placeholder']);
    assert.equal(r.status, 1, id);
    assert.match(r.stderr, /scene id/);
  }
});

test('a failed audio build leaves its version folder free for the retry', () => {
  const d = tmpdir();
  const out = path.join(d, 'audio', 'v1');
  const r = run('assemble-audio.mjs', ['--narration', narration(d, one), '--voice-dir', path.join(d, 'voice'), '--take', 't1', '--out', out]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /missing take/);
  assert.equal(fs.existsSync(out), false);
  assert.deepEqual(fs.readdirSync(path.join(d, 'audio')), []);
});

test('a placeholder build writes timing and is refused a second time', () => {
  const d = tmpdir();
  const out = path.join(d, 'audio', 'p1');
  const n = narration(d, one);
  assert.equal(run('assemble-audio.mjs', ['--narration', n, '--out', out, '--placeholder']).status, 0);
  assert.ok(fs.existsSync(path.join(out, 'timing.json')));
  const r = run('assemble-audio.mjs', ['--narration', n, '--out', out, '--placeholder']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /exists/);
});

test('lint-text.mjs finds personal data in code-like literals and in spoken-only text', () => {
  const d = tmpdir();
  fs.writeFileSync(path.join(d, 'scene.tsx'), 'export const A = () => <Card label="admin@example.com" />;\n');
  const r = run('lint-text.mjs', [path.join(d, 'scene.tsx')]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /personal/);
  const n = narration(d, [{id: 's01', sentences: [{text: 'Contact support.', say: 'Contact admin@example.com.'}]}]);
  const r2 = run('lint-text.mjs', [n]);
  assert.equal(r2.status, 1);
  assert.match(r2.stdout, /s01 \(spoken\)/);
});

test('lint-text.mjs fails a note that the names shown are fictitious', () => {
  const d = tmpdir();
  fs.writeFileSync(path.join(d, 'scene.tsx'), 'export const A = () => <div>Companies, people and data shown are fictitious.</div>;\n');
  const r = run('lint-text.mjs', [path.join(d, 'scene.tsx')]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /disclaimer/);
});

test('lint-text.mjs leaves class names alone', () => {
  const d = tmpdir();
  fs.writeFileSync(path.join(d, 'scene.tsx'), 'export const A = () => <div className="test stage">Order shipped.</div>;\nconst k = \'demo\';\n');
  const r = run('lint-text.mjs', [path.join(d, 'scene.tsx')]);
  // "test stage" has a space, so it reads as text and fails; the bare key 'demo' does not.
  assert.match(r.stdout, /"test"/);
  assert.doesNotMatch(r.stdout, /"demo"/);
});

test('stills.mjs refuses a folder from an earlier round', () => {
  const d = tmpdir();
  const out = path.join(d, 'r1');
  fs.mkdirSync(path.join(out, '.bundle'), {recursive: true});
  const timing = path.join(d, 'timing.json');
  fs.writeFileSync(timing, JSON.stringify({order: ['s01'], scenes: {s01: {length: 2, offset: 0}}}));
  const r = run('stills.mjs', ['--project', d, '--timing', timing, '--out', out]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /earlier round/);
});

test('stills.mjs refuses an interval of zero', () => {
  const d = tmpdir();
  fs.writeFileSync(path.join(d, 'timing.json'), JSON.stringify({order: [], scenes: {}}));
  const r = run('stills.mjs', ['--project', d, '--timing', path.join(d, 'timing.json'), '--out', path.join(d, 'q'), '--every', '0']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--every must be a positive number/);
});

test('render.mjs needs a topic name for its files', () => {
  const d = tmpdir();
  const none = run('render.mjs', ['--project', d, '--audio', d, '--out', path.join(d, 'r')]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /--name <film-topic>/);
  const bad = run('render.mjs', ['--project', d, '--audio', d, '--out', path.join(d, 'r'), '--name', 'Master Share']);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /lowercase words joined by hyphens/);
});

test('qa.mjs warns when a scene reveals something too close to its cut', () => {
  const d = tmpdir();
  const video = path.join(d, 'late-reveal.mp4');
  // A test pattern; a white box appears at 2.6 s, 0.4 s before scene s01 ends at 3.0 s.
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=4', '-vf', "drawbox=x=200:y=120:w=240:h=120:color=white:t=fill:enable='gte(t,2.6)'", '-c:v', 'libx264', '-pix_fmt', 'yuv420p', video]);
  assert.equal(ff.status, 0, ff.stderr?.toString());
  const timing = path.join(d, 'timing.json');
  fs.writeFileSync(timing, JSON.stringify({placeholder: true, order: ['s01', 's02'], scenes: {s01: {offset: 0, length: 3, words: []}, s02: {offset: 3, length: 1, words: []}}}));
  const r = run('qa.mjs', [video, '--out', path.join(d, 'qa'), '--timing', timing]);
  assert.match(r.stdout, /WARN last reveal: .*s01 \(0\.[3-5] s\)/);
});

test('qa.mjs fails an empty poster frame and a long silence between scenes', () => {
  const d = tmpdir();
  const video = path.join(d, 'blank-start.mp4');
  // 0.5 s of plain background, then a test pattern: frame 0 is empty, the rest has content.
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0x8899ee:size=640x360:rate=30:duration=0.5', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=3.5', '-filter_complex', '[0:v][1:v]concat=n=2:v=1[v]', '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', video]);
  assert.equal(ff.status, 0, ff.stderr?.toString());
  const timing = path.join(d, 'timing.json');
  const words = (s, e) => [{w: 'one', s, e, seg: 0}];
  fs.writeFileSync(timing, JSON.stringify({placeholder: false, voice_engines: ['elevenlabs'], order: ['s01', 's02', 's03'], scenes: {s01: {offset: 0, length: 2, words: words(0.6, 0.9)}, s02: {offset: 2, length: 1.5, words: words(1.0, 1.2)}, s03: {offset: 3.5, length: 0.5, words: []}}}));
  const r = run('qa.mjs', [video, '--out', path.join(d, 'qa'), '--timing', timing]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL poster frame/);
  assert.match(r.stdout, /FAIL silence between scenes: .*s01 to s02: 2\.10 s/);
});

test('qa.mjs fails a film shorter than its timing, and a scene that is not in the file', () => {
  const d = tmpdir();
  const video = path.join(d, 'short.mp4');
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=2', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '2', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', video]);
  assert.equal(ff.status, 0, ff.stderr?.toString());
  const timing = path.join(d, 'timing.json');
  fs.writeFileSync(timing, JSON.stringify({placeholder: false, voice_engines: ['elevenlabs'], order: ['s01', 's02'], scenes: {s01: {offset: 0, length: 2}, s02: {offset: 2, length: 2}}}));
  const r = run('qa.mjs', [video, '--out', path.join(d, 'qa'), '--timing', timing]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FAIL scene starts: .*s02 .*not in the file/);
  assert.match(r.stdout, /FAIL length/);
  assert.match(r.stdout, /FAIL loudness: silent/);
  const again = run('qa.mjs', [video, '--out', path.join(d, 'qa'), '--timing', timing]);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /not empty; use a new --out/);
});
