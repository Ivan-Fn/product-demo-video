# Storyboard, draft <N>: <film title>

<!--
Copy to storyboard/STORYBOARD-draft<N>.md. Never edit an earlier draft: copy it to a new number.
Open with what the film is and what it shows, for someone who opens this file cold. The history
of drafts belongs in the last section only.
-->

This is the storyboard for <product>'s <length, e.g. "two and a half minute"> product film. It tells <one sentence: who does what, what changes, and what the viewer sees the product show that the other system does not>.

Viewers: <who watches it, e.g. "a partner's sales lead and the security leaders they sell to">. They watch once and must be able to retell it. Where it will be shown: <website, a partner call, a trade show loop>. <If it lives on a website: no dates anywhere.>

Captures referred to below are in `<captures folder>`; every claim's evidence is in the table "Facts the film relies on".

## The idea in one paragraph

<The setting (who runs what, where, who uses it), the change, who gained access they should not have, what the vendor's own tools record and conclude, what the product adds, and what the team does about it. Five to eight sentences.>

## The case, set out

<One column per case. Two cases are hard to follow when interleaved: tell one fully, then the next, or tell one only.>

| | <Case name> |
|---|---|
| The change | <who changed what, in plain words> |
| What the person who made it may have intended | <the innocent reading: answer "what if it was meant?"> |
| Who gained access that should not have it | <the people, named by role> |
| What was recorded | <what actually happened, from the evidence> |
| What the vendor's tools record | <the log row, alert or console entry> |
| What the vendor's tools conclude | <quoted verdict, if any> |
| What the product adds | <the reach, the requester, the blast radius> |
| The fix | <the narrowest undo, and the question to ask the person who made the change> |

## Scenes

<Spoken spellings for the voice go in narration.json "say", not here. Section tags use the seller's own terms.>

### Part 1. <part name>

**1. <Scene title>.** (sources: `<capture or file>`)
- **On screen:** <what the viewer sees, in order, each change tied to a spoken word. Name every person and system the first time.>
- **Narration:** "<exact words, as they will be spoken>"
- **Label:** <section tag, if this scene starts one>
- **Caption:** <one line, under about 70 characters, or none>
- **Hold:** <seconds from the scene's last narrated word to the scene's end, with the key screen still showing; at least 4 s for the product's own screens (ProductPage scenes)>

**2. <Scene title>.** (sources: ...)
- **On screen:** ...
- **Narration:** "..."

### Part 2. <part name>

...

**<last>. Close.**
- **On screen:** end card: <product>, <one line on what it does>, <up to three short lines>, "Companies, people and data shown are fictitious."
- **Narration:** "<one action the viewer can take>"

## Production notes

- <Which screens are recreations from saved text, and what they leave out.>
- <Invented names that replace real ones, the same on every screen: "<Invented name>, <role>".>
- <What to crop or remove: dates, emails, ids, IP addresses, build names, staff names, internal setup names.>
- <Manual steps that must not be animated as automatic, and their on-screen label.>
- <Quotes that must be verbatim, and lines from the source that must not appear (hedges, counts that need explaining).>

## Facts the film relies on

| Claim (as said or shown) | Evidence (file and line, or capture) |
|---|---|
| <claim> | <evidence, or "pending: <the file that is needed>" when it has not arrived> |

## Narration length

About <W> words (the sum of the `words` column that `assemble-audio.mjs` prints): <W / 152> minutes at 152 words a minute before pauses, about <estimate> with pauses and holds. `assemble-audio.mjs --placeholder` gives the timed length per scene.

## Changes from draft <N-1>

- <What reviewers asked for and how it was applied, with the review files.>
- <What the user asked for.>
