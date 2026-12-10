# product-demo-video

An agent skill (a `SKILL.md` with scripts, templates and a starter project, packaged as a plugin) for narrated product explainer films, from under a minute to about four. The film cuts between recreated screens from the systems in the story (a vendor console, a team chat app, the product's own pages and its reach graph) and shows the same event twice: once as the vendor's tools see it, once with the product.

The skill runs the work as a sequence of gates, so money and review time are spent only once the story is settled:

1. Brief and evidence: every claim the film will make points at a file.
2. Storyboard, timed without a voice, with a facts table.
3. Review by independent reviewers before any voice or render.
4. Narration with ElevenLabs, one request per sentence, with planned pauses.
5. Audio assembly that writes every word's time to `timing.json`.
6. Remotion scenes anchored to narrated words, checked as stills.
7. Render, automated QA, and a share copy under 25 MB.
8. Every draft, take, build and render kept, with an index.

![The example film's reach graph: one new role lights a path from every person in chat to card payments](docs/example-reach.png)

![The example film's before and after card](docs/example-verdict.png)

## Install

As a plugin, from a local clone:

```bash
claude plugin marketplace add /path/to/product-demo-video
claude plugin install product-demo-video@product-demo-video
```

Or copy `skills/product-demo-video` into `~/.claude/skills/` (all projects) or a project's `.claude/skills/`.

## Prerequisites

| Need | For | Install |
|---|---|---|
| Node 20.19 or later (22.12 or later on the 22 line) | every script, and Remotion's bundler | https://nodejs.org |
| ffmpeg and ffprobe | audio assembly, loudness, share copies, QA | `brew install ffmpeg` or your package manager |
| Remotion (npm, inside the starter) | rendering | `npm install` in a copy of `skills/product-demo-video/starter` |
| ElevenLabs API key, optional | the narration | set `ELEVENLABS_API_KEY`; the scripts read it and never print or store it |
| Whisper, optional | the narration-order check | `pip install mlx-whisper` on Apple silicon, or `pip install openai-whisper`; or point `WHISPER_BIN` at either |
| macOS `say`, optional | a placeholder voice before the script is approved | built into macOS |

The scripts need no npm packages of their own.

## Quick start

Render the fictional example film (33 s) with no voice key:

```bash
SKILL=skills/product-demo-video
cp -R $SKILL/starter /tmp/film-remotion && (cd /tmp/film-remotion && npm ci)

# timing without a voice, a synthesised music pad, and timing.json
node $SKILL/scripts/assemble-audio.mjs --narration $SKILL/starter/example/narration.json \
  --out /tmp/film/audio/p1 --placeholder --pad

# master, voice-only cut, share copy, source snapshot
node $SKILL/scripts/render.mjs --project /tmp/film-remotion --audio /tmp/film/audio/p1 --out /tmp/film/renders/p1

# contact sheet, empty frames, scene starts, loudness
node $SKILL/scripts/qa.mjs /tmp/film/renders/p1/master.mp4 --out /tmp/film/qa/p1 --timing /tmp/film/audio/p1/timing.json
```

On a Mac, hear a draft with the system voice instead of silence:

```bash
node $SKILL/scripts/voice.mjs --narration $SKILL/starter/example/narration.json --voice-dir /tmp/film/voice --take s1 --engine say
node $SKILL/scripts/assemble-audio.mjs --narration $SKILL/starter/example/narration.json --voice-dir /tmp/film/voice --take s1 --out /tmp/film/audio/s1 --pad
```

Then ask the agent for a film in plain words, for example: "Make a 3 minute partner video showing how one admin change to our support bot's login exposes customer records, with and without our product." The skill starts at the brief and stops for your approval before any voice or render.

## What is in the skill

| Path | What it is |
|---|---|
| `skills/product-demo-video/SKILL.md` | The gated workflow the agent follows |
| `skills/product-demo-video/templates/` | Brief, storyboard, review brief and version index |
| `skills/product-demo-video/references/` | Story and claims rules, screen and pace rules, voice and audio findings, the Remotion starter guide |
| `skills/product-demo-video/scripts/` | `voice.mjs`, `assemble-audio.mjs`, `stills.mjs`, `render.mjs`, `share.mjs`, `qa.mjs`, `lint-text.mjs`, and `test/` with checks of their guards |
| `skills/product-demo-video/starter/` | Remotion project: product page frame, vendor console card, chat window, entity graph with reach lighting, verdict card, caption bar, section tag, title card, end card, and a fictional example film |
| `evals/` | Three cases for `claude plugin eval` |

## What QA checks

`qa.mjs` makes contact sheets of the whole film and fails on: frames it cannot decode; a stretch of 1 s or more with only the background on screen; a scene with nothing on screen, or missing, 0.2 s after it starts; a file whose length differs from its timing; a voiced build that is silent; loudness more than 1 LU from -16 LUFS or a true peak above -1 dBTP; a file over the size limit. With `--whisper` it transcribes each scene and compares the words, in order, with the narration. `lint-text.mjs` fails on dates, setup wording (lab, test, mock, demo), emails, IP addresses and ids in the narration (as written and as spoken), storyboard and scene source, and warns on relative dates and spoken hedges.

## Checks and evals

The scripts' guards have checks that need no key and make no network request:

```bash
node --test skills/product-demo-video/scripts/test/scripts.test.mjs
```

The three eval cases in `evals/` run the skill end to end with Claude Code. They need shell and file tools, which the eval command grants only when asked, and each run is billed to your Claude account:

```bash
claude plugin eval . --allow-tools Bash Write Edit
```

`one-sentence-change` needs macOS, because it uses the `say` voice.

## Licences

- This repository: MIT. See [LICENSE](LICENSE).
- **Remotion** is not MIT. Its free licence covers an individual, a for-profit company of up to 3 employees, a non-profit, and anyone evaluating Remotion before using it commercially; any other company needs a Remotion company licence. Read https://www.remotion.dev/license before using the starter for work.
- **Inter** (the starter's font) is installed from npm as `@fontsource-variable/inter` under the SIL Open Font License 1.1.
- **ElevenLabs**: narration made with it is subject to your ElevenLabs plan's terms, including commercial use.
- **Music**: the `--pad` option synthesises its own bed with ffmpeg. Read the licence of any track you pass with `--music` in full and keep it with the project.
- The example film's companies, people and product are fictitious.
