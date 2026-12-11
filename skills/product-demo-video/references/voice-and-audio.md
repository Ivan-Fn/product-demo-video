# Voice and audio

What was measured with ElevenLabs' Eleven v4 model, and how `voice.mjs` and `assemble-audio.mjs` use it. Read this before generating the first take. Measurements are from December 2026; recheck the model page before relying on them, because models change.

## The narration file

`narration.json` is the single source of the spoken words. Each scene lists its sentences, the planned pause after each one, and lead and tail silence:

```json
{
  "voice": {"voice_id": "...", "model": "eleven_v4", "format": "mp3_44100_128", "seed": 365,
            "settings": {"stability": 0.75, "similarity_boost": 0.75, "style": 0, "use_speaker_boost": true}},
  "say": {"Tarnwell": "Tarn-well"},
  "scenes": [
    {"id": "s01", "lead": 0.3, "tail": 0.6, "sentences": ["First sentence.", "Second sentence."], "pauses": [0.5]},
    {"id": "s09", "lead": 0, "tail": 2.4, "sentences": []}
  ]
}
```

- `say` maps a written word to the spelling the voice should read. It applies only to the request text. Timing and scene anchors keep the written words: `assemble-audio.mjs` maps the spoken word times back onto the written sentence.
- A sentence may be an object: `{"text": "...", "take": "t2"}` uses a newer take for that sentence only; `{"text": "...", "split": ["tools,"]}` cuts the take after that word, at the quietest 20 ms before the next word, so a pause can go inside a long sentence. Each split adds one entry to `pauses`.
- A scene with no sentences is a silent hold (an end card).
- Scene ids become file names: letters, digits, `-` and `_` only. `master`, `bed`, `build`, `timing`, `source`, `props` and `scene` are reserved.
- Optional top-level keys for the `say` placeholder: `placeholder_voice` (a macOS voice name) and `placeholder_rate` (words a minute, default 152).

## Eleven v4: what works

| Item | Finding |
|---|---|
| Model id | `eleven_v4` |
| Pauses | SSML break tags are ignored (not read aloud, not billed). A blank line gives the same 0.3 s as a sentence end. `...` gives about 0.45 s. `[pause]` gives about 1.0 to 1.1 s. There is no markup for 0.4, 0.8 or 1.2 s |
| Speed | The `speed` setting is accepted and ignored: takes at 0.7, 0.9, 1.0 and 1.1 had identical timing. Natural pace is about 152 words a minute. Stretching with ffmpeg `atempo=0.95` keeps the pitch but made the film feel slow; viewers preferred the natural pace with planned pauses |
| Stability | 0.75 for an even, unemotional narrator; style 0 |
| Stitching | `previous_request_ids`, up to 3, keeps the voice continuous across requests. Ids must be under 2 hours old |
| Normalisation | `apply_text_normalization: "on"` |
| Output | `voice.mjs` accepts MP3 formats only. `mp3_44100_128` (the default) works on every plan; `mp3_44100_192` needs the Creator plan or higher |
| Edges | each one-sentence file carries about 0.1 s of silence at each end |
| Pronunciation | Spell acronyms and product names the way they should sound, in `say`. Whisper writes digits, so it cannot tell "V zero" from "V oh": listen once |

## The recipe

1. **One request per sentence.** It is the only way to get a pause of any chosen length on v4. `voice.mjs` sends the sentences in order, each with the request ids of up to three previous sentences.
2. **Join with planned silence minus 0.2 s.** A join planned at 0.8 s measured 1.01 s without the correction, because of the two 0.1 s edges. `assemble-audio.mjs` subtracts 0.2 s.
3. **Pause lengths:** about 0.5 s between sentences and about 1.0 s at a scene change (tail plus the next lead, plus the takes' own 0.2 s). No silence between two spoken lines longer than 1.5 s, across scene cuts included: a reviewer who cut a film for a video site trimmed every longer pause by hand. A screen that needs reading time gets it from a reveal on an earlier word, never from silence. Only the opening title (up to 1.5 s before the first word) and the end card hold longer. `qa.mjs` fails a gap between scenes over 1.5 s.
4. **Never cut inside a word.** Splits go at the quietest point between two words, keeping about 0.1 s of the take's own pause on each side. Every piece gets a 12 ms fade.
5. **Scene lengths land on whole frames** (1/30 s), so picture and sound never drift apart over a long film.
6. **Small changes regenerate only the changed sentences.** Give the new sentence a new take name (`"take": "t2"`); every other take is reused. A take is reused only if it was made by the same engine and voice from the same text, so a changed sentence under its old take name stops the run instead of reusing the old audio. A take is complete when its `.json` exists; the audio is written first and the `.json` last.
7. **Budget characters before each run.** `voice.mjs --dry-run` prints the characters it would send; `--budget N` refuses to go over. Every request is logged in `voice/usage.log`.

## Placeholder voices

Before the script is approved, time it without a voice: `assemble-audio.mjs --placeholder` estimates word times at 152 words a minute and writes silent stems and a real `timing.json`. To hear a draft, `voice.mjs --engine say --take s1` makes takes with the macOS `say` command at the same pace (estimated word times). Neither is for a film anyone outside the team sees.

Neither timing matches the real voice exactly. The starter's example film runs 33.2 s as a placeholder build and 28.8 s from `say` takes at the same nominal pace. After the real voice is made, read the scene table that `assemble-audio.mjs` prints and restore each planned hold with the pauses and tails, in a new narration version.

## Mix and loudness

- **Default to no music** (`--no-music`). Product films get cut into shorter versions, and a music bed makes every cut audible and reads as ominous under a security story. Add a bed only when the brief asks for one.
- Music sits under the voice by sidechain compression keyed on the voice (threshold 0.02, ratio 6, attack 20 ms, release 500 ms).
- Two-pass `loudnorm` to -16 LUFS integrated, -2.0 dBTP true peak, for web video. The headroom below QA's -1.0 dBTP limit is for the share copy's AAC encode, which can raise the true peak by about 0.8 dB.
- `--pad` synthesises a soft pad with ffmpeg (no licence to clear). `--music file` uses your own track: read its licence in full first and keep the licence text with the project.
- The master mix, a voice-only master, and both cut per scene are written, so any scene can be rendered alone and any cut can be made later without the music.
