---
name: product-demo-video
description: Makes narrated product explainer films, from 30 seconds to 4 minutes, that cut between recreated screens from several systems (vendor consoles, chat apps, the product's pages and reach graph) and tell one story with a before and after. Covers the whole gated pipeline - brief and evidence, a storyboard with a facts table, independent review before anything is paid for, ElevenLabs narration one sentence at a time with planned pauses, audio assembly that writes word timings, a Remotion render driven by those timings, automated QA (empty frames, length, loudness, narration order, on-screen wording) and a share copy under 25 MB, with every version kept. Use it whenever someone asks for a product video, demo video, explainer, launch or partner film, a "with and without our product" video, a storyboard or script for such a film, a narrated walkthrough of a security or SaaS product, or wants an existing product video re-cut, re-voiced, re-timed or checked. Not for short vertical social reels cut from raw footage.
license: MIT
metadata:
  version: 0.2.0
---

# Product demo video

A narrated film for people who watch once and must be able to retell it: a partner's sales team, a buyer, a website visitor. It cuts between recreated screens from the systems in the story and the product's own pages, and it shows the same event twice, once as the vendor's tools see it and once with the product. Most films run a few minutes. A short film of under a minute tells one case (see "Short films").

The work is gated. Each gate has a condition that must be true before the next one starts, because the expensive steps (voice characters, renders, the reviewer's time) are cheap to repeat only when the story is already settled. The person commissioning the film decides when a render happens; while they are still changing the script, change the script and run reviews, and do not render.

## Paths and commands

`$PDV` below is the absolute path of the folder that holds this SKILL.md (it contains `scripts/`, `templates/`, `references/`, `starter/`). Run every command from the film's own folder, so the film's relative paths (`narration/`, `audio/`, `renders/`) resolve. Shell variables do not carry between separate tool calls: start each command with `PDV=/absolute/path/to/product-demo-video;` or write the path out.

## Prerequisites

- Node 20.19 or later (22.12 or later on the 22 line; Remotion's bundler requires it) and ffmpeg with ffprobe on PATH.
- The Remotion starter: `npm ci` in a copy of `$PDV/starter/`. Remotion is not MIT. It is free for an individual, a for-profit company of up to 3 employees, a non-profit, and anyone evaluating it before commercial use; any other company needs a Remotion company licence (https://www.remotion.dev/license). Ask about this at the brief gate and record the answer.
- For narration: an ElevenLabs API key in `ELEVENLABS_API_KEY` (or a dotenv file passed with `--env-file`). The scripts read it and never print or store it. Without a key, use placeholder timing or the macOS `say` voice until the script is approved.
- Optional: Whisper (`mlx_whisper` on Apple silicon, or `whisper` from openai-whisper, or `WHISPER_BIN=/path/to/bin`) for the narration-order check.

## Terms used at every gate

- **Hold**: the time from the end of a scene's last narrated word to the end of the scene, with the scene's key screen still on screen. `assemble-audio.mjs` prints it per scene as `hold_after_voice`. Keep it to 0.6 to 1.5 s (up to 2.5 s on the end card): the screen is already on view while it is narrated, and a longer silence reads as dead air.
- **The product's screens**: scenes whose key screen is one of the product's own pages (the `ProductPage` frame, such as its reach graph or a finding). Each is on view, complete, for at least 4 s in total, counting the time it is narrated. Cards that compare two systems, title cards and end cards are not product screens.
- **Build names**: audio builds and their renders are numbered by kind, and a name is never reused. `p1`, `p2` ... are `--placeholder` builds (no voice), `s1`, `s2` ... are builds from macOS `say` takes, `v1`, `v2` ... are builds from the real voice. Renders and QA rounds take the name of the audio build they come from (`renders/v1`, `qa/v1`, `qa/v1-share`). The scripts refuse an existing folder.

## A film project

Create one folder per film and keep everything in it. Nothing is overwritten: drafts, takes, audio builds and renders all carry version names, because the film will be cut into other versions later.

```
<film>/
  BRIEF.md                     $PDV/templates/BRIEF.md
  INDEX.md                     $PDV/templates/INDEX.md: every draft, take, build, render, QA round
  evidence/                    captures (image and saved text), logs, reports the claims rest on
  storyboard/STORYBOARD-draft1.md, -draft2.md, ...
  reviews/REVIEW-BRIEF-draft1.md, review-<reviewer>-draft1.md, ...
  narration/narration-v1.json  the spoken words, pauses and voice settings
  voice/                       takes <scene>-<nn>-<take>.mp3 (or .wav) + .json, usage.log
  audio/p1/, s1/, v1/          timing.json, master and per-scene mixes and voice stems
  remotion/                    a copy of $PDV/starter/ (your scenes in src/film/scenes.tsx)
  renders/v1/                  master, voice-only cut, scenes, share copy, source snapshot
  qa/v1/                       contact sheets, qa-report.md, whisper.json
```

## The gates

### 1. Brief

Fill `BRIEF.md` with the person commissioning the film: viewers, where it is shown, length, the one-sentence claim, the before and after, the cases, the seller's own terms for the sections, names to invent, voice and budget, licences, and any rules they have already given. If they give feedback across rounds, keep it in the brief as a numbered list: it is the best source of rules, and every review checks against it.

**Done when** every line of the brief has an answer. "Not known" is an answer. If the Remotion licence question cannot be answered yet, write "open" and continue: it must be settled before the build gate (gate 7), because that is where the starter is first used.

### 2. Evidence

Save every screen the film will recreate as an image and as text (the text is what the recreation is built from). Put logs, reports and recorded verdicts in `evidence/`. Decide the invented names for every real person, customer and tenant, and list what must be removed: dates, emails, ids, IP addresses, build names, setup names that say lab or test.

**Done when** each claim the film will make points at a file, and the redaction list is written.

**When the evidence has not arrived**, do not invent it and do not wait idle. Draft the storyboard (gate 3) with every claim marked in the facts table as `pending: <what file is needed>`, time it, and write the review brief. Then stop before the review gate: reviewers check claims against evidence first, so a review without it is wasted. Tell the person commissioning the film exactly which files are needed.

### 3. Storyboard

Copy `$PDV/templates/STORYBOARD.md` and read `$PDV/references/story.md` first. Each scene has what is on screen (every change tied to a spoken word), the exact narration, a section tag, a caption and the hold. The facts table lists every claim with its evidence. Put the narration in `narration/narration-v1.json` (format in `$PDV/references/voice-and-audio.md`) and time it without a voice:

```bash
node "$PDV/scripts/assemble-audio.mjs" --narration narration/narration-v1.json --out audio/p1 --placeholder
node "$PDV/scripts/lint-text.mjs" storyboard/STORYBOARD-draft1.md narration/narration-v1.json
```

Each timing change is a new narration version and a new build (`narration-v2.json`, `audio/p2`). The word count is the sum of the `words` column in the printed table.

Placeholder timing assumes 152 words a minute. The real voice and the `say` voice each run at their own pace, so the voiced film is usually a few seconds shorter or longer per scene. After voicing (gate 6), compare the printed table with the storyboard's holds and fix any gap with the pauses and tails in a new narration version. Never fix it by changing the words.

**Done when** the timed length is within the brief's target, each of the product's screens is on view for at least 4 s in total, no silent tail is over 1.5 s except on the end card, `lint-text.mjs` reports no failure, and the storyboard opens with what the film is, for someone who opens it cold.

### 4. Review before any voice or render

Copy `$PDV/templates/REVIEW-BRIEF.md`, replace every `<...>` with the film's values, and give the same brief to at least two independent reviewers, each in a fresh session that sees the files and not your opinion of them. Use different models where you can (for example a second model family through its own command-line tool) and add a reviewer who reads as the target viewer. Give three of the reviewers a narrow job each, because one reviewer asked to check everything checks claims against the facts table and stops there:

- **Accuracy:** every product screen and every claim against the product itself (its source code, its docs, a capture), not only against the facts table. For each scene: supported today, supported only on an unreleased branch, or not supported. Labels, column names, menu items and views count as claims.
- **Realism:** a sceptical technical buyer (a CTO or architect) asks whether the setup and the fix are how real systems and teams work: would anyone build it that way, would the fix really keep the service running, would the logs really show that. A film can be accurate about the product and still stage an implausible case.
- **Selling:** the person commissioning the film, or a reviewer who reads as them: does it answer the brief, and does it still sell once the unsupported claims are gone.

If a reviewer cannot run (a usage limit), say so to the person commissioning the film and ask whether to wait; do not substitute silently. Collect their verdicts in `reviews/`, apply what holds up, and write the next draft with a "Changes from draft N" section at the end. Show the person commissioning the film the storyboard and the review summary.

**Done when** every reviewer's verdict is "render as is" or "render after these changes" with those changes applied, and the person commissioning the film says to go ahead. Structural changes later come back to this gate; wording changes inside a scene do not.

### 5. Voice

```bash
node "$PDV/scripts/voice.mjs" --narration narration/narration-v1.json --voice-dir voice --take t1 --dry-run   # characters and budget
node "$PDV/scripts/voice.mjs" --narration narration/narration-v1.json --voice-dir voice --take t1 --budget 6000
```

One request per sentence on `eleven_v4`, each carrying the request ids of up to three earlier sentences in narration order. `--engine` is `elevenlabs` (the default) or `say`, spelled exactly. Existing takes are reused, never overwritten, and only when they were made by the same engine and voice from the same text; otherwise the script stops and asks for a new take name. That is why `say` takes and real takes need different names (`--take s1` for say, `--take t1` for the real voice). To change one sentence later, give it `"take": "t2"` in the narration and run again: only that sentence is sent.

**Done when** every sentence has a take, the characters are logged in `voice/usage.log`, and someone has listened once for names, acronyms and numbers (Whisper cannot tell them apart).

### 6. Audio assembly

```bash
node "$PDV/scripts/assemble-audio.mjs" --narration narration/narration-v1.json --voice-dir voice --take t1 --out audio/v1 --no-music
```

Joins the sentences with the planned pauses (minus the 0.2 s the take edges already carry), cuts only between words, puts each scene on whole frames, ducks the music under the voice, normalises to -16 LUFS, and writes `timing.json` with every word's time. It refuses a take whose text no longer matches the narration. Use `--music track.wav` for a licensed track instead of the synthesised pad. An interrupted build leaves nothing behind, so the same `--out` can be used again.

**Done when** the printed table shows each scene's length and hold as planned.

### 7. Build the scenes

Settle the Remotion licence first. Copy `$PDV/starter/` to `remotion/`, run `npm ci` there, and read `$PDV/references/remotion.md` and `$PDV/references/screens.md`. Write the scenes in `remotion/src/film/scenes.tsx` and point `remotion/src/scenes.tsx` at `FILM_SCENES`; the example in `src/example/` shows every component. Anchor every move to a narrated word. Check before rendering the film:

```bash
(cd remotion && npx tsc --noEmit)
node "$PDV/scripts/stills.mjs" --project remotion --timing audio/v1/timing.json --out qa/r1 --scenes s01,s02
node "$PDV/scripts/lint-text.mjs" remotion/src/film
```

Anchors are resolved when a frame renders, not when the code compiles: a typecheck does not catch an anchor on a word the narration no longer has. Stills or a render do. Read every contact sheet. Fix, then take stills again into a new round folder (`qa/r2`).

**Done when** typecheck passes, stills of every changed scene render, every scene has content by 0.2 s, vendor cards fill the band between the section tag and the caption with text as large as the product's screens, and no sheet shows a date, a real name or setup wording.

### 8. Render and QA

```bash
node "$PDV/scripts/render.mjs" --project remotion --audio audio/v1 --out renders/v1 --name <film-topic> --scenes all
node "$PDV/scripts/qa.mjs" renders/v1/<film-topic>-v1.mp4 --out qa/v1 --timing audio/v1/timing.json --narration narration/narration-v1.json --whisper
node "$PDV/scripts/qa.mjs" renders/v1/<film-topic>-v1-share-1600.mp4 --out qa/v1-share --timing audio/v1/timing.json --max-mb 25
```

`--name` is the film's topic in lowercase words joined by hyphens (`acme-vendor-breach`); every file is named `<topic>-<version>`, so a file sent on its own says which film and version it is. `render.mjs` writes the master (captions and music), a cut without captions and with voice only, each scene alone with `--scenes`, the share copy (at most 24 MB, 1600x900), the props it used, a snapshot of `src/` and `render.json`. A rerun into the same folder resumes only if the source and the audio build are unchanged. `share.mjs` is only for a share copy at another size or of another master. `qa.mjs` needs a new `--out` for each round. It makes contact sheets and fails on: frames it cannot decode; an empty frame 0 (the poster); any background-only stretch of 1 s or more; any empty frame from 0.1 s before to 0.3 s after a scene starts; (it warns on a still picture of 5 s or more); a gap of over 2 s between one scene's last word and the next scene's first (it also warns when a scene's picture settles less than 2 s before its cut); a file whose length differs from the timing; a voiced build that is silent; loudness off -16 LUFS by more than 1 LU or a true peak above -1 dBTP; a file over `--max-mb`; and, with `--whisper`, a scene whose transcript does not match the narration in order.

**Done when** both QA reports have no FAIL, every contact sheet has been read, one frame of the share copy has been checked at full size for legible small text, and a viewer review has run (below).

**Viewer review.** After the first render of each structure, give a fresh reviewer the master, its `timing.json`, the storyboard and `$PDV/templates/VIEWER-REVIEW.md`. It watches as a first-time viewer would: it measures the silences and still stretches, looks at frames around every cut, and lists what a viewer notices (dead air, empty or half-built frames, layouts out of proportion, captions ahead of the picture, anything that looks like a mockup). Each finding comes with a fix for the film and, when a rule or check of this skill let it through, the change to the skill.

### 9. Hand-over and versions

Add the version to `INDEX.md`: storyboard draft, narration, takes, audio build, render, QA, what changed and why. Write what was not shown as the storyboard said, and what nobody has listened to yet. Hand over the share copy and the master paths.

For the next round: a wording change regenerates only the changed sentences (new take names) and rebuilds audio and render as new versions; a structural change goes back to the storyboard and review gates.

## Short films (30 to 60 seconds)

One case only, four to six scenes: the system and its users, the change, the product's screen with its 4 s hold, the before and after card, the end card. No part title cards. About 60 to 110 words of narration. The gates are the same; the review can be shorter, but it still happens before any voice or render. The starter's example film is a 33 s film of this shape.

## Rules that apply at every gate

These are the ones broken most often. `$PDV/references/story.md` and `$PDV/references/screens.md` have the rest and the reasons.

- Every claim on screen or in narration has a row in the facts table. Verdicts are quoted verbatim. A supported claim is not hedged aloud; an unsupported one is not made.
- No dates on screen or in narration for a film that will live on a website. Nothing says lab, test, mock or demo. Real people, emails, ids and IP addresses are replaced or removed, and the same invented name is used on every screen. No screen says the companies, people or data are fictitious: the invented names already show it, and the note makes the product look staged.
- The viewer is told what each case is, why it is bad even if intended, and who gained access that should not have it. One case at a time.
- Each of the product's screens is on view for at least 4 s, counting its narration; silent tails stay at 0.6 to 1.5 s. Vendor cards are scaled to fill the frame.
- Frame 0 is the poster: a title card or the first card, complete. Every scene whips in or opens complete; no cut shows the background.
- Every product page is recreated from the product's own labels, menus and proportions, and every product claim is checked against the product, not only against the facts table.
- Keep every draft, take, build and render. Never overwrite; the scripts refuse to.

## Files

| Path | What it is |
|---|---|
| `templates/BRIEF.md`, `STORYBOARD.md`, `REVIEW-BRIEF.md`, `VIEWER-REVIEW.md`, `INDEX.md` | The documents each gate fills; `VIEWER-REVIEW.md` is the brief for the review of a render |
| `references/story.md` | Story shape, claims, names, dates, length |
| `references/screens.md` | Recreated screens, sizes, timing, motion vocabulary, defects seen before |
| `references/voice-and-audio.md` | Narration file format, Eleven v4 findings, pause recipe, mix and loudness |
| `references/remotion.md` | Starter layout, components, writing a scene, rendering, licence |
| `scripts/voice.mjs` | Narration takes, one request per sentence (ElevenLabs, or macOS `say` as a placeholder) |
| `scripts/assemble-audio.mjs` | Planned pauses, word timings, `timing.json`, mixes and stems; `--placeholder` needs no voice |
| `scripts/stills.mjs` | Stills and contact sheets of chosen scenes at their key moments |
| `scripts/render.mjs` | Master, voice-only cut, scenes, share copy, source snapshot |
| `scripts/share.mjs` | A share copy at another size or of another master |
| `scripts/qa.mjs` | Contact sheets, decode, empty frames, scene starts, length, loudness, size, Whisper narration order |
| `scripts/lint-text.mjs` | Dates, setup wording, personal data and hedges in narration (written and spoken), storyboards and scene source |
| `scripts/test/scripts.test.mjs` | Checks of the scripts' guards: `node --test "$PDV/scripts/test/scripts.test.mjs"` |
| `starter/` | Remotion project with the components, an empty `src/film/`, and a 33 s fictional example film |
