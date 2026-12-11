#!/usr/bin/env node
// Checks the words a viewer will see or hear against the film's rules.
//
//   node lint-text.mjs <file or folder> ... [--allow word,word] [--ban word,word]
//
// Reads narration.json (every sentence as written, and as spoken: the sentence's "say" and the
// file's "say" spellings), storyboards (the On screen, Narration, Label and Caption lines) and
// scene source (.tsx/.ts string literals, JSX attribute values and JSX text, comments skipped).
// A literal that looks like code (no space, no capital) is still checked for dates and personal
// data; only the wording rule skips it, so class names and keys do not trip it.
//
// FAIL (exit 1):
//   date      a calendar date, month and day, or a year: the film will outlive it
//   wording   lab, test, mock, demo, sandbox, staging, dummy, fake: a viewer reads the setup as
//             not real (add your own with --ban; let a word through with --allow)
//   personal  an email address, IPv4 address, UUID or long hex/number id
//   disclaimer "fictitious", "fictional", "for illustration": a note that the names are invented;
//             the viewer can see that, and the note makes the product look staged
// WARN:
//   relative  yesterday, today, last week: dates in disguise
//   hedge     "medium confidence", "low confidence", "not an attack": a hedge said aloud undoes
//             a claim the evidence supports; keep it on the recreated screen if the source shows it
import fs from 'node:fs';
import path from 'node:path';
import {die, parseArgs, rel, spoken} from './lib/media.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args._.length) die('usage: lint-text.mjs <file or folder> ... [--allow a,b] [--ban c,d]');
const allow = new Set(String(args.allow ?? '').toLowerCase().split(',').filter(Boolean));
const bans = ['lab', 'labs', 'test', 'tests', 'testing', 'mock', 'mocked', 'mocks', 'demo', 'sandbox', 'staging', 'dummy', 'fake', ...String(args.ban ?? '').toLowerCase().split(',').filter(Boolean)].filter((w) => !allow.has(w));

const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const RULES = [
  ['FAIL', 'date', new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\b`)],
  ['FAIL', 'date', /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b(?:19|20)\d{2}\b/],
  ['FAIL', 'wording', new RegExp(`\\b(?:${bans.join('|')})\\b`, 'i')],
  ['FAIL', 'personal', /[\w.+-]+@[\w-]+\.[\w.-]+/],
  ['FAIL', 'disclaimer', /\b(?:fictitious|fictional|for illustration(?: only| purposes)?)\b/i],
  ['FAIL', 'personal', /\b(?:\d{1,3}\.){3}\d{1,3}\b/],
  ['FAIL', 'personal', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['FAIL', 'personal', /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{16,}\b|\b\d{9,}\b/i],
  ['WARN', 'relative', /\b(?:yesterday|today|tomorrow|tonight|last (?:week|month|year)|next (?:week|month))\b/i],
  ['WARN', 'hedge', /\b(?:medium|low) confidence\b|\bnot an attack\b/i],
];

// ---------------------------------------------------------------- what a viewer sees, per file type
function fromSource(text) {
  const out = [];
  const lines = text.split('\n');
  let inBlock = false;
  lines.forEach((raw, i) => {
    let line = raw;
    if (inBlock) {
      const end = line.indexOf('*/');
      if (end < 0) return;
      line = line.slice(end + 2);
      inBlock = false;
    }
    line = line.replace(/\/\*.*?\*\//g, '');
    const open = line.indexOf('/*');
    if (open >= 0) {
      line = line.slice(0, open);
      inBlock = true;
    }
    line = line.replace(/(^|[^:'"`])\/\/.*$/, '$1');
    if (/^\s*import\s/.test(line)) return;
    for (const m of line.matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'|"([^"\\]*(?:\\.[^"\\]*)*)"|`([^`$]*)`/g)) {
      const s = m[1] ?? m[2] ?? m[3] ?? '';
      if (!s) continue;
      out.push([i + 1, s, !(/\s/.test(s) || /[A-Z]/.test(s))]);
    }
    for (const m of line.matchAll(/>([^<>{}]+)</g)) if (m[1].trim()) out.push([i + 1, m[1]]);
  });
  return out;
}

function fromStoryboard(text) {
  return text.split('\n').flatMap((l, i) => (/\*\*(On screen|Narration|Label|Caption|Tag)s?:?\*\*|^\s*-?\s*(On screen|Narration|Label|Caption|Tag):/i.test(l) ? [[i + 1, l]] : []));
}

function fromNarration(text) {
  const n = JSON.parse(text);
  const map = n.say ?? {};
  const out = [];
  for (const s of n.scenes ?? []) {
    for (const x of s.sentences ?? []) {
      const written = typeof x === 'string' ? x : x.text;
      const said = spoken(typeof x === 'string' ? x : (x.say ?? x.text), map);
      out.push([s.id, written]);
      if (said !== written) out.push([`${s.id} (spoken)`, said]);
    }
  }
  return out;
}

function files(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return [p];
  return fs.readdirSync(p).flatMap((f) => (['node_modules', '.bundles', 'out', '.git'].includes(f) ? [] : files(path.join(p, f))));
}

let fails = 0;
let warns = 0;
let checked = 0;
for (const target of args._) {
  for (const f of files(path.resolve(target))) {
    const ext = path.extname(f);
    const text = fs.readFileSync(f, 'utf8');
    let items;
    if (ext === '.json' && /"scenes"/.test(text) && /"sentences"/.test(text)) items = fromNarration(text);
    else if (ext === '.md') items = fromStoryboard(text);
    else if (ext === '.tsx' || ext === '.ts') items = fromSource(text);
    else continue;
    checked++;
    for (const [where, s, codeLike] of items) {
      for (const [level, rule, re] of RULES) {
        if (codeLike && rule !== 'date' && rule !== 'personal') continue;
        const m = s.match(re);
        if (!m) continue;
        if (level === 'FAIL') fails++;
        else warns++;
        console.log(`${level} ${rule.padEnd(8)} ${rel(f)}:${where}  "${m[0]}" in: ${s.trim().slice(0, 110)}`);
      }
    }
  }
}
console.log(`${checked} file(s) checked: ${fails} fail, ${warns} warn`);
process.exit(fails ? 1 : 0);
