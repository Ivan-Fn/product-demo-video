# Viewer review: <film title>, render <version>

<!--
Copy to reviews/VIEWER-REVIEW-<version>.md and give it to a fresh reviewer after the first render
of each structure. Replace every <...>. The reviewer changes no files.
-->

Review a rendered product film as a first-time viewer would experience it, and turn every problem into a fix for this film and, when a rule or check of the skill let it through, a change to the skill.

Files:
- `<path>/renders/<version>/<topic>-<version>.mp4`: the film.
- `<path>/audio/<build>/timing.json`: scene lengths, offsets and word times. A scene's hold is the silence after its last word.
- `<path>/storyboard/STORYBOARD-draft<N>.md`: what each scene should show.
- `<path>/qa/<version>/`: contact sheets, one tile every 2 s.
- The skill: `$PDV/SKILL.md`, `$PDV/references/screens.md`, `$PDV/references/story.md`, `$PDV/scripts/qa.mjs`, `$PDV/scripts/assemble-audio.mjs`.

Measure first:
- Silences in the voice-only cut (`<topic>-<version>-nocap-voice.mp4`): `ffmpeg -i <file> -af silencedetect=noise=-40dB:d=0.8 -f null -`. List every gap over 1.2 s with its time and scene.
- Still picture: `ffmpeg -i <file> -vf freezedetect=n=0.0005:d=5 -f null -`.
- Frames around every cut: extract frames 0.1 s before to 0.3 s after each scene start, and frame 0.

Then look for what a viewer notices: dead air; a screen with nothing changing for long; an empty poster; a cut that flashes the background; a card or heading shown before its content; text too small at 1600x900; a layout out of proportion or a window that changes size between scenes; captions that appear before the picture shows what they say, or that repeat the narration; grey bars, empty columns or anything else that looks like a mockup; an end card without the spoken call to action.

Output, under 900 words: (1) measured facts, (2) findings most severe first, each with a time stamp and the fix, (3) skill changes, each with the file and the proposed rule text or check.
