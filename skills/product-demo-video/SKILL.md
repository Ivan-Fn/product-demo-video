---
name: product-demo-video
description: Makes narrated 2 to 4 minute product explainer films that cut between recreated screens from several systems (vendor consoles, chat apps, the product's pages and reach graph) and tell one story with a before and after. Covers the whole gated pipeline - brief and evidence, a storyboard with a facts table, independent review before anything is paid for, ElevenLabs narration one sentence at a time with planned pauses, audio assembly that writes word timings, a Remotion render driven by those timings, automated QA (empty frames, loudness, narration order, on-screen wording) and a share copy under 25 MB, with every version kept. Use it whenever someone asks for a product video, demo video, explainer, launch or partner film, a "with and without our product" video, a storyboard or script for such a film, a narrated walkthrough of a security or SaaS product, or wants an existing product video re-cut, re-voiced, re-timed or checked. Not for short vertical social reels cut from raw footage.
license: MIT
metadata:
  version: 0.1.0
---

# Product demo video

A narrated film of 2 to 4 minutes for people who watch once and must be able to retell it: a partner's sales team, a buyer, a website visitor. It cuts between recreated screens from the systems in the story and the product's own pages, and it shows the same event twice, once as the vendor's tools see it and once with the product.

The work is gated. Each gate has a condition that must be true before the next one starts, because the expensive steps (voice characters, renders, the reviewer's time) are cheap to repeat only when the story is already settled. The person commissioning the film decides when a render happens; while they are still changing the script, change the script and run reviews, and do not render.

Paths below are relative to this file: `scripts/`, `templates/`, `references/`, `starter/`.

## Prerequisites

- Node 18 or later and ffmpeg (with ffprobe) on PATH.
- The Remotion starter: `npm install` in a copy of `starter/`. **Remotion's licence is free only for individuals and companies of up to 3 employees**; anyone else needs a company licence (https://www.remotion.dev/license). Ask about company size at the brief gate and record the answer.
- For narration: an ElevenLabs API key in `ELEVENLABS_API_KEY` (or a dotenv file passed with `--env-file`). The scripts read it and never print or store it. Without a key, use placeholder timing or the macOS `say` voice until the script is approved.
- Optional: Whisper (`mlx_whisper` on Apple silicon, or `whisper` from openai-whisper, or `WHISPER_BIN=/path/to/bin`) for the narration-order check.

## A film project

Create one folder per film and keep everything in it. Nothing is overwritten: drafts, takes, audio builds and renders all carry version names, because the film will be cut into other versions later.

```
<film>/
  BRIEF.md                     templates/BRIEF.md
  INDEX.md                     templates/INDEX.md: every draft, take, build, render, QA round
  evidence/                    captures (image and saved text), logs, reports the claims rest on
  storyboard/STORYBOARD-draft1.md, -draft2.md, ...
  reviews/REVIEW-BRIEF-draft1.md, review-<reviewer>-draft1.md, ...
  narration/narration-v1.json  the spoken words, pauses and voice settings
  voice/                       takes <scene>-<nn>-<take>.mp3 + .json, usage.log
  audio/v1/                    timing.json, master and per-scene mixes and voice stems
  remotion/                    a copy of starter/ (scenes in src/film/)
  renders/v1/                  master, voice-only cut, scenes, share copy, source snapshot
  qa/v1/                       contact sheets, qa-report.md, whisper.json
```

## The gates

### 1. Brief

Fill `BRIEF.md` with the person commissioning the film: viewers, where it is shown, length, the one-sentence claim, the before and after, the cases, the seller's own terms for the sections, names to invent, voice and budget, licences, and any rules they have already given. If they give feedback across rounds, keep it in the brief as a numbered list: it is the best source of rules, and every review checks against it.

**Done when** every line of the brief has an answer and the Remotion licence question is settled.

### 2. Evidence

Save every screen the film will recreate as an image and as text (the text is what the recreation is built from). Put logs, reports and recorded verdicts in `evidence/`. Decide the invented names for every real person, customer and tenant, and list what must be removed: dates, emails, ids, IP addresses, build names, setup names that say lab or test.

**Done when** each claim the film will make points at a file, and the redaction list is written.

### 3. Storyboard

Copy `templates/STORYBOARD.md` and read `references/story.md` first. Each scene has what is on screen (every change tied to a spoken word), the exact narration, a section tag, a caption and the hold. The facts table lists every claim with its evidence. Put the narration in `narration/narration-v1.json` (format in `references/voice-and-audio.md`) and time it without a voice:

```bash
node scripts/assemble-audio.mjs --narration narration/narration-v1.json --out audio/p1 --placeholder
node scripts/lint-text.mjs storyboard/STORYBOARD-draft1.md narration/narration-v1.json
```

**Done when** the timed length is within the brief's target, the product's screens each hold at least 4 s, `lint-text.mjs` reports no failure, and the storyboard opens with what the film is, for someone who opens it cold.

### 4. Review before any voice or render

Copy `templates/REVIEW-BRIEF.md` and give the same brief to at least two independent reviewers, each in a fresh session that sees the files and not your opinion of them. Use different models where you can (for example a second model family through its own command-line tool) and add a reviewer who reads as the target viewer. Collect their verdicts in `reviews/`, apply what holds up, and write the next draft with a "Changes from draft N" section at the end. Show the person commissioning the film the storyboard and the review summary.

**Done when** every reviewer's verdict is "render as is" or "render after these changes" with those changes applied, and the person commissioning the film says to go ahead. Structural changes later come back to this gate; wording changes inside a scene do not.

### 5. Voice

```bash
node scripts/voice.mjs --narration narration/narration-v1.json --voice-dir voice --take t1 --dry-run   # characters and budget
node scripts/voice.mjs --narration narration/narration-v1.json --voice-dir voice --take t1 --budget 6000
```

One request per sentence on `eleven_v4`, each carrying the request ids of up to three earlier sentences. Existing takes are reused, never overwritten. To change one sentence later, give it `"take": "t2"` in the narration and run again: only that sentence is sent.

**Done when** every sentence has a take, the characters are logged in `voice/usage.log`, and someone has listened once for names, acronyms and numbers (Whisper cannot tell them apart).

### 6. Audio assembly

```bash
node scripts/assemble-audio.mjs --narration narration/narration-v1.json --voice-dir voice --take t1 --out audio/v1 --pad
```

Joins the sentences with the planned pauses (minus the 0.2 s the take edges already carry), cuts only between words, puts each scene on whole frames, ducks the music under the voice, normalises to -16 LUFS, and writes `timing.json` with every word's time. Use `--music track.wav` for a licensed track instead of the synthesised pad.

**Done when** the printed table shows each scene's length and hold as planned.

### 7. Build the scenes

Copy `starter/` to `remotion/`, run `npm install`, and read `references/remotion.md` and `references/screens.md`. Write the scenes in `src/film/` and point `src/scenes.tsx` at them; the example in `src/example/` shows every component. Anchor every move to a narrated word. Check before rendering the film:

```bash
(cd remotion && npx tsc --noEmit)
node scripts/stills.mjs --project remotion --timing audio/v1/timing.json --out qa/r1 --scenes s01,s02
node scripts/lint-text.mjs remotion/src/film
```

Read every contact sheet. Fix, then take stills again into a new round folder.

**Done when** typecheck passes, every scene has content by 0.2 s, vendor cards fill most of the frame with text as large as the product's screens, and no sheet shows a date, a real name or setup wording.

### 8. Render and QA

```bash
node scripts/render.mjs --project remotion --audio audio/v1 --out renders/v1 --scenes all
node scripts/qa.mjs renders/v1/master.mp4 --out qa/v1 --timing audio/v1/timing.json --narration narration/narration-v1.json --whisper
node scripts/qa.mjs renders/v1/master-share-1600.mp4 --out qa/v1-share --timing audio/v1/timing.json --max-mb 25
```

`render.mjs` writes the master (captions and music), a cut without captions and with voice only, each scene alone with `--scenes`, a share copy under 24 MB at 1600x900, the props it used and a snapshot of `src/`. `qa.mjs` makes contact sheets, fails on any background-only stretch of 1 s or more and on any scene that is empty 0.2 s after it starts, checks loudness (-16 LUFS within 1 LU, true peak at or below -1 dBTP), checks size, and with `--whisper` compares each scene's transcript with the narration.

**Done when** both QA reports have no FAIL, every contact sheet has been read, and one frame of the share copy has been checked at full size for legible small text.

### 9. Hand-over and versions

Add the version to `INDEX.md`: storyboard draft, narration, takes, audio build, render, QA, what changed and why. Write what was not shown as the storyboard said, and what nobody has listened to yet. Hand over the share copy and the master paths.

For the next round: a wording change regenerates only the changed sentences (new take names) and rebuilds audio and render as new versions; a structural change goes back to the storyboard and review gates.

## Rules that apply at every gate

These are the ones broken most often. `references/story.md` and `references/screens.md` have the rest and the reasons.

- Every claim on screen or in narration has a row in the facts table. Verdicts are quoted verbatim. A supported claim is not hedged aloud; an unsupported one is not made.
- No dates on screen or in narration for a film that will live on a website. Nothing says lab, test, mock or demo. Real people, emails, ids and IP addresses are replaced or removed, the same invented name on every screen, and the end card says the companies and people shown are fictitious.
- The viewer is told what each case is, why it is bad even if intended, and who gained access that should not have it. One case at a time.
- The product's screens hold at least 4 s. Vendor cards are scaled to fill the frame. The first element of every scene is on screen by 0.2 s.
- Keep every draft, take, build and render. Never overwrite; the scripts refuse to.

## Files

| Path | What it is |
|---|---|
| `templates/BRIEF.md`, `STORYBOARD.md`, `REVIEW-BRIEF.md`, `INDEX.md` | The documents each gate fills |
| `references/story.md` | Story shape, claims, names, dates, length |
| `references/screens.md` | Recreated screens, sizes, timing, motion vocabulary, defects seen before |
| `references/voice-and-audio.md` | Narration file format, Eleven v4 findings, pause recipe, mix and loudness |
| `references/remotion.md` | Starter layout, components, writing a scene, rendering, licence |
| `scripts/voice.mjs` | Narration takes, one request per sentence (ElevenLabs, or macOS `say` as a placeholder) |
| `scripts/assemble-audio.mjs` | Planned pauses, word timings, `timing.json`, mixes and stems; `--placeholder` needs no voice |
| `scripts/stills.mjs` | Stills and contact sheets of chosen scenes at their key moments |
| `scripts/render.mjs` | Master, voice-only cut, scenes, share copy, source snapshot |
| `scripts/share.mjs` | Two-pass share copy under a size limit |
| `scripts/qa.mjs` | Contact sheets, empty frames, scene starts, loudness, size, Whisper narration order |
| `scripts/lint-text.mjs` | Dates, setup wording, personal data and hedges in narration, storyboards and scene source |
| `starter/` | Remotion project with the components and a 30 s fictional example film |
