# Story and claims

These rules come from many review rounds of narrated product films for a security product, watched by the CTO who commissioned them, by partner sales teams and by their customers. Each rule names the problem it fixed. Read this before writing the first storyboard draft, and give it to every reviewer.

## The shape that works

A 2 to 4 minute film in four movements (a film under a minute keeps the same order with one scene each; see "Short films" in SKILL.md):

1. **Set the scene.** What the system is, who uses it, where it runs, and what the vendor's own console knows about it. Name every system and person the first time they appear. Viewers liked an opening that explained the agent, its users and its reach before anything went wrong.
2. **The change.** One everyday change by a real role (an admin), and who can now reach what they should not. Tell the viewer why it is bad.
3. **Before and after.** The same input, seen with the vendor's tools alone and then with the product: "Same change. Two answers." This is the beat partners retell.
4. **What the team does, and the close.** The narrowest fix, the question to ask the person who made the change, and one action for the viewer.

One idea per shot. A shot makes one point: a list, then one row lifted; a page, then one section.

## Rules

- **Answer "what if it was meant?"** Partners and customers ask how anyone knows a change is bad, and whether an incident should be raised at all. A change can be correct and intended and still widen what a shared login reaches, so that people who should not see the data now can. Say who gained access that should not have it, by role, in every case.
- **Tell one case at a time.** Two cases interleaved lose the viewer. Either set out both at the start and then tell them one after the other, or tell one.
- **Connect every section to the one before.** A section that starts without a link to what was just shown ("Now the security team's view") feels like a different film. The bridge sentence names what carries over.
- **Show reach as reach.** Use the product's real graph, relabelled, with the path lighting up and a zoom to the new reach. A two-box drawing does not convince.
- **Do not rest a case on a gap the viewer can close.** "The vendor's tool could not see it because the connector was off" invites "then turn it on". Rest it on what the vendor's tool cannot know even when fully connected.
- **Do not raise a question the film cannot answer.** "Who approved it? No approval on file" was cut because no standard system records approvals for agents, so the scene had nothing to show.
- **Use the seller's terms.** Section tags and the end card use the words of the sales deck the film will sit beside.
- **Keep title cards short.** About 1.2 s, fading as the first shot of the part starts underneath.
- **Close on an action.** "Pick one agent that runs outside your main cloud. See what it can reach." The end card shows the spoken action line and the web address, so a viewer who stops the film there can act on it.
- **Stage a case a technical buyer believes.** Accurate product screens are not enough: the setup and the fix must be how real systems and teams work. An agent that calls a second AI vendor to draft the replies its own model already writes, or a fix that removes the very feature the service depends on while the film says customers are still served, loses a CTO at that scene. Have a realism reviewer read every draft (SKILL.md, gate 4).
- **Say what the product records, not what the story implies.** If the product records that a run called a tool and separately what the agent can reach, the film says exactly that. It does not say the run read the data, or what the call sent, unless a screen in the product shows it.

## Claims

- **Every claim on screen or in the narration has a row in the facts table** with the file and line that support it. Reviewers check claims against that table first.
- **Quote verdicts verbatim.** A vendor's classification line ("False Positive", "True Positive") is copied exactly. Paraphrase only in narration, and say it is a paraphrase in the production notes.
- **Do not hedge a supported claim aloud.** A true positive is a true positive: do not say "medium confidence" or "though not an attack" in narration. If the recreated screen carries the source's own confidence line, it may stay on screen; leave out summaries and counts that need explaining.
- **Do not overclaim either.** If a controlled run did not reproduce a result, the film does not claim it. A verdict from two different runs is not a before and after.
- **Label recreations and manual steps.** A recreated investigation is labelled as recorded ("Recorded investigation"). A step an operator did by hand ("added to the incident by the analyst") is never animated as automatic.
- **Say what the product does today.** A feature on the build list is not narrated as shipped.

## Names, dates and data

- **No dates on screen or in the narration** when the film will live on a website. Crop "Last read …", "Changed …" and table date columns, or rebuild the screen without them.
- **Nothing says lab, test, mock, demo, sandbox or staging**, on screen or in narration. Rename setup names ("XYZ Lab Agent" becomes the agent's story name).
- **Replace real people with invented ones**, the same invented name on every screen ("Jordan Reyes, billing admin": first name, last name, role). Remove emails, tenant and object ids, IP addresses, build names and staff names. Redact with a pill that says what was removed, or rebuild the screen; never leave real values under a blur.
- **No fictitious-data note.** Do not put "Companies, people and data shown are fictitious." or any similar note on the end card or any other screen. The invented names already show it, and the note makes the product look staged. `lint-text.mjs` fails on it.
- `scripts/lint-text.mjs` checks the narration, storyboard and scene source for dates, banned wording, personal data and hedges. It cannot read pixels: check captured images by eye.

## Length

The voice speaks about 152 words a minute. Holds on the product's screens (at least 4 s each) and planned pauses add 20 to 30 percent. A 3 minute film carries about 400 words of narration; a 45 s film about 80. Earlier films ran a minute longer than their storyboard said, because nobody timed the narration before rendering: run `assemble-audio.mjs --placeholder` on every draft and put the timed length in the storyboard.
