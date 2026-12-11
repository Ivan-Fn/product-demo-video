# Review brief: <film title>, storyboard draft <N>, before rendering

<!--
Copy to reviews/REVIEW-BRIEF-draft<N>.md. Give the same brief to every reviewer, each in a fresh
session with no access to the others' answers. Give them the files, not your opinion of them.
Replace every <...> before sending: <path> is the film folder's absolute path, <length> the timed
length from the latest placeholder or voiced build, <who> the viewers from the brief.
-->

Review the storyboard for <product>'s product film. It will be voiced and rendered next, so this is the last check before money and review time are spent.

Files:
- `<path>/storyboard/STORYBOARD-draft<N>.md`: the storyboard, about <length>.
- `<path>/evidence/`: the evidence the facts table points at.
- `<path>/BRIEF.md`: the brief, including the rules the person commissioning the film has set.

Viewers: <who>. They watch once.

Check, in this order:

1. **Claims against evidence.** Every spoken line and every on-screen label about the product, a vendor or a customer must be supported by the facts table and the file it names, and by the product itself: its source, docs or a capture. A recreated page's labels, columns, menu items and views are claims too. For each scene, say "supported today", "supported only on an unreleased branch" or "not supported". Flag any line that says more than its evidence. Flag any verdict or quote that is not verbatim.
2. **Realism.** Would a technical buyer believe the setup and the fix: would anyone build it that way, would the fix really keep the service running, would the logs really show that?
3. **Logic for a first-time viewer.** Does each scene follow from the one before? Is every person, system and label introduced by name before it is used? Is "what if the change was intended?" answered? Is any case resting on a gap the viewer could close themselves ("then turn that feature on")?
4. **The retell test.** In one sentence each: what does the film claim, and what would the viewer tell a colleague afterwards? If those differ from the storyboard's opening paragraph, say how.
5. **Rule breaks.** Dates on screen or in narration; lab, test, mock or demo wording; real names, emails, ids or IP addresses; hedges spoken aloud that the evidence does not require; manual steps animated as automatic; vendor screens smaller or less legible than the product's.
6. **Pace.** Any scene that carries more than one idea, any product screen on view for under 4 seconds in total, any silent tail over 1.5 seconds, any title card longer than about 1.5 seconds.

Output: a verdict ("render as is", "render after these changes", or "do not render"), then the findings, most severe first. Each finding gives the scene, the exact line, and the replacement line. Keep it under 700 words. Read only: change no files.
