# Screens, motion and pace

How the frame is built, and the defects that kept coming back. Read this before writing scenes in Remotion.

## Recreated screens, not screenshots

Vendor consoles, chat apps and the product's own pages are simplified HTML recreations built from saved page text (save the text of every capture next to its image). Only the part the narration talks about is legible; the rest is left out. Never draw grey bars or placeholder rows: a viewer reads them as a mockup. If a column's values must be removed (dates), remove the column, do not leave it empty. Recreation keeps out dates, emails, ids and build names, keeps the frame legible at share-copy size, and avoids imitating a vendor's branding. Vendor cards in the starter use neutral styling and a generic mark, named in plain words ("Cloud admin console").

**The product's own pages are recreated from the product, not from memory.** Take each page's labels, column names and navigation from the product's source or a capture: the sidebar's items, groups, icons and proportions, a table's real columns, the exact wording of a finding. A recreated page that shows a menu item, a column or a view the product does not have is a claim the product cannot back, and a technical viewer spots it. Show a view where the product puts it (a view reached from another page has no sidebar item of its own).

If a vendor's AI output carries a disclaimer ("AI-generated content may be incorrect"), keep it on the recreation.

## Size

- **Fill the frame.** Vendor cards that sat small in the middle of the frame read as unimportant and could not be read. Scale them to span most of the 1920x1080 frame.
- **Text at least as large as the product's screens.** Body text 24 to 28 px, card titles 34 px or more, nothing that carries meaning below 22 px at 1080p (`theme.ts`).
- **Leave the caption band clear.** Cards stop about 70 px above the caption.
- **One stage for the whole film.** The product's window has the same position and size in every product scene, and a row of cards is laid out for its final count from the start. A window that changes width between scenes, or a lone card on the left of an empty frame, looks unfinished.
- **Proportions inside a recreated page match the product's.** A sidebar whose text is too large for its width looks fake even when every label is right. Scale the whole page up instead (draw it at a smaller logical size and scale it), so text grows and proportions stay.

## Time

- **Frame 0 is the poster.** A player shows the first frame before play and while it buffers. Draw a title card (the product's name and the film's title) or the first card complete at frame 0, with no fade-in. `qa.mjs` fails an empty frame 0.
- **No cut shows the background.** Every scene enters with a whip from the previous scene's last frame (`<Whip>`), or opens on a complete frame; scenes never fade in from an empty stage. `qa.mjs` checks every frame from 0.1 s before to 0.3 s after each scene start.
- **No background-only stretch of 1 s or more** anywhere. `qa.mjs` fails on it.
- **The product's screens are on view, complete, for at least 4 s in total, counting the time they are narrated.** In early films the product's screens flew past while vendor animations took longer. The fix is not silence: a later film held 4 s of silence after each product scene, and the viewer heard 3.5 to 4.5 s of dead air on a frozen screen at every scene end.
- **The last reveal stays readable.** A scene's final change (the last node, a verdict, a takeaway line) is on screen at least 2.5 s before the cut. Bring it in on an earlier word, or lengthen the tail. One film showed its key result, "Matched", for 1 s. `qa.mjs` warns when a scene's picture settles less than 2 s before its cut.
- **Silent tails are short.** The silence after a scene's last word is 0.6 to 1.5 s; up to 2.5 s only on the end card. `assemble-audio.mjs` warns on a tail over 1.5 s, and `qa.mjs` fails a gap of over 2 s between scenes.
- **Change the picture on words, not with a continuous zoom.** A screen that sits unchanged for a long stretch reads as a slide, so give it a beat tied to the narration: a mark, a ring, a row lifting, a card arriving. Never animate a slow continuous scale or drift on a screen with text. Chromium snaps glyphs to the pixel grid on every frame, so the lines visibly shake up and down; one film added a 3 % drift to every scene to pass a still-picture check and the viewer saw every page shimmer. `qa.mjs` warns at 5 s of a still picture; it is a prompt to add a beat, not a failure.
- **A container arrives with its content.** A card, list or page never appears more than 1 s before its first row, and a heading never sits with nothing under it. An empty findings list or a lone "Recommended action" heading reads as a broken page.
- **Pauses line up with screen changes.** Anchor every move to a narrated word (`T.w('payments')`), never to a fixed second, so a new take or a new pause moves the picture with it. Start a move under the end of the previous sentence, not after the silence.
- **Anchors on repeated words pick the wrong one.** The starter throws when a word occurs twice and no occurrence is given, and when an anchor word is missing from the narration.
- **Captions:** one line per scene, a short summary, never a transcript, not over the UI's key area. Anchor the caption to the narrated word that introduces it (`caption: [text, 'word']` in the scene registry), so it appears when the screen shows what it states, never before. Drop a caption that only repeats the narration.

## Motion vocabulary

From a study of a large vendor's launch film, adapted:

| Device | Use | Starter |
|---|---|---|
| Card rise | a card or panel arrives: fade and rise 30 px with a soft spring | `Card` with `sp(t, on, SMOOTH)` |
| Lift | one row or card comes forward, the rest stays | `Table` rows with `liftAt` |
| Pop | a chip or badge that marks the change | `Chip`, `POP` spring |
| Marker | a highlighter sweeps behind a quoted phrase | `Mark` |
| Ring | an orange ring around a region | `Ring` |
| Push back | the previous shot blurs and shrinks behind a new card | `Behind` |
| Whip | camera pan between shots with motion blur | `Whip` |
| Drift | only on a picture without small text (a background, a diagram of icons): a slow zoom makes text shimmer | `ProductPage drift` |
| Reach lighting | a path turns red and pulses run from each person to the new data | `EntityGraph` `reach`, `pulses`, `litPaths` |
| Camera | a slow zoom to the new reach during the hold | `EntityGraph` `camera` |
| Title card | a dark card, blur-in title, 1.2 s, fades as the shot starts | `TitleCard` |

Colours mean something: green good, red bad, amber warning; use them only for that.

## Defects seen before, as a checklist

- Graph nodes overlapping their own "not reachable" note.
- A card too narrow for its banner text.
- A person badge showing over a chat card that had moved.
- A product table on screen for less than 4 s.
- Cards that moved into a container before they had appeared.
- An anchor left on a word the new narration no longer contains.
- A date still visible in a table column nobody highlighted.
- The share copy's small text blurred by compression: check one frame of the share copy at full size.
- An empty poster: frame 0 was background only, because the first card faded in.
- 4 s of silence after every product scene, read by the viewer as dead air.
- Grey placeholder rows and an empty "When" column that made a product page look like a mockup.
- A sidebar with invented items, text too large for its width, and no icons.
- A caption that appeared before the screen showed what it said.
- Text that shook up and down on every page, from a continuous 3 % zoom added to avoid a still picture.
- A title card that changed after 1.3 s, too fast to read: hold a title card that a viewer must read for about 2.5 s.
