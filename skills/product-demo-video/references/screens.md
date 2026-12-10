# Screens, motion and pace

How the frame is built, and the defects that kept coming back. Read this before writing scenes in Remotion.

## Recreated screens, not screenshots

Vendor consoles, chat apps and the product's own pages are simplified HTML recreations built from saved page text (save the text of every capture next to its image). Only the part the narration talks about is legible; the rest is left out or drawn as grey bars. Recreation keeps out dates, emails, ids and build names, keeps the frame legible at share-copy size, and avoids imitating a vendor's branding. Vendor cards in the starter use neutral styling and a generic mark, named in plain words ("Cloud admin console").

If a vendor's AI output carries a disclaimer ("AI-generated content may be incorrect"), keep it on the recreation.

## Size

- **Fill the frame.** Vendor cards that sat small in the middle of the frame read as unimportant and could not be read. Scale them to span most of the 1920x1080 frame.
- **Text at least as large as the product's screens.** Body text 24 to 28 px, card titles 34 px or more, nothing that carries meaning below 22 px at 1080p (`theme.ts`).
- **Leave the caption band clear.** Cards stop about 70 px above the caption.

## Time

- **First element within 0.2 s of every scene start.** Several scenes opened on an empty stage for 0.5 to 2 s. Either the first card arrives by 0.1 to 0.2 s, or the scene whips in from the previous scene's last frame (`<Whip>`).
- **No background-only stretch of 1 s or more** anywhere. `qa.mjs` fails on it.
- **The product's screens hold at least 4 s each**, after the narration that introduces them. In early films the product's screens flew past while vendor animations took longer.
- **Pauses line up with screen changes.** Anchor every move to a narrated word (`T.w('payments')`), never to a fixed second, so a new take or a new pause moves the picture with it. Start a move under the end of the previous sentence, not after the silence.
- **Anchors on repeated words pick the wrong one.** The starter throws when a word occurs twice and no occurrence is given, and when an anchor word is missing from the narration.
- **Captions:** one line per scene, a short summary, never a transcript. Not over the UI's key area.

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
| Drift | the page never sits still: 1 to 3 percent drift over the hold | `ProductPage drift` |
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
