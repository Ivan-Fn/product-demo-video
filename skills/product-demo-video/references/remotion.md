# The Remotion starter

How the starter project is laid out, what each component does, and how to write a scene. Read this before the build gate.

## Licence first

Remotion is not MIT. Its free licence covers an individual, a for-profit company of up to 3 employees, a non-profit, and anyone evaluating Remotion before using it commercially. Any other company needs a Remotion company licence. Check https://www.remotion.dev/license for the current terms before using the starter for work, and record the answer in the brief.

## Layout

```
remotion/                      a copy of starter/
  src/
    index.ts, Root.tsx         compositions: Master, Scene, Background
    Film.tsx                   the film: one <Series.Sequence> per scene, lengths from timing
    scenes.tsx                 the registry: scene id -> {Visual, caption}
    timing.ts                  anchors on narrated words (useScene)
    theme.ts                   colours and text sizes; MIN_TEXT is the floor
    anim.ts                    tween and spring helpers on scene seconds
    fonts.ts                   Inter, bundled from npm (no network at render time)
    components/
      Stage.tsx                Background, Card, CaptionBar, SectionTag, TitleCard, Ring, Mark,
                               Redact, Chip, Whip, Behind
      Screens.tsx              ProductPage, ConsoleCard, Table, ChatWindow, Mention
      EntityGraph.tsx          the reach graph with reach lighting, pulses and camera
      Cards.tsx                VerdictCard (before and after), EndCard
    film/scenes.tsx            your film's scenes (FILM_SCENES), empty in the starter
    example/                   the fictional example film and its timing.json
  example/narration.json       the example's narration
```

## Timing comes in as props

`scripts/assemble-audio.mjs` writes `timing.json`. `scripts/render.mjs` passes it to the `Master` and `Scene` compositions as props, with the audio file under `public/audio/<build>/`. The film's length, every scene's length, and every anchor come from that file, so rendering a new audio build needs no source change. Studio opens on `src/example/timing.json`; to preview your own build in Studio, copy its `timing.json` over that file or pass props in Studio's props panel.

## Writing a scene

```tsx
const Change = ({t}: {t: number}) => {
  const T = useScene('s02');                       // anchors for this scene
  const p = sp(t, 0.05, SMOOTH);                   // first element by 0.2 s
  return (
    <div className="stage">
      <ConsoleCard x={150} y={190} w={1620} h={540} p={p} console="Cloud admin console" section="Role assignments">
        <Table t={t} size={34} cols={['Principal', 'Role', 'Assigned by']} widths={[480, 540, 520]}
          rows={[
            {cells: ['app-login', 'Reader', 'Setup']},
            {at: T.w('role') - 0.1, liftAt: T.w('Payments'), tone: 'bad',
             cells: ['app-login', <Chip t={t} on={T.w('Payments')}>+ Payments Approver</Chip>, 'Jordan Reyes, admin']},
          ]} />
      </ConsoleCard>
      <SectionTag t={t}>The change</SectionTag>
    </div>
  );
};
```

Write it in `src/film/scenes.tsx`, register it in `FILM_SCENES` there, and point `src/scenes.tsx` at `FILM_SCENES` instead of `EXAMPLE_SCENES`. The registry entry looks like this: `s02: {Visual: Change, caption: ["One new role on the agent's login.", 'role']}`. The caption's second item is the narrated word it appears on (add a third item, the occurrence, for a repeated word), so it never shows before the screen does; a number of seconds still works. To enter from the previous scene without an empty frame: `{Visual: ({t}) => <Whip t={t} at={0} id="w12" from={<Previous t={99} />} to={<Change t={t} />} />}`.

Rules the components already follow, and your scenes should too:

- Everything is a pure function of `t` (scene seconds). No state, no effects: any frame renders alone, so a still matches the film.
- Times are anchors (`T.w(word)`, `T.we(word)`, `T.seg(i)`, `T.voiceEnd`) or a lead under 0.2 s. A word that occurs twice needs its occurrence: `T.w('role', 2)`.
- Sizes come from `theme.ts`. Vendor and product screens use the same sizes.
- Real names, dates and ids never go into source: they would end up on screen.

## Components

| Component | What it draws | Key props |
|---|---|---|
| `ProductPage` | the product's page: dark top bar, mark, breadcrumb, left nav, content | `product`, `crumb`, `nav`, `drift`, children |
| `ConsoleCard` | a vendor console in neutral styling | `console` (plain name), `section`, children |
| `Table` | rows for a console or page; rows can arrive and lift | `cols`, `widths`, `rows[].at`, `rows[].liftAt`, `size` |
| `ChatWindow` | a generic team chat with avatars and an APP badge for the agent | `channel`, `messages[]` (`at`, `who`, `bot`, `badge`) |
| `EntityGraph` | people, agent, logins, roles, data in columns | `nodes[]` (`col`, `row`, `tone`, `at`, `reach`), `edges`, `pulses`, `litPaths`, `camera` |
| `VerdictCard` | "Same change. Two answers." with two sides | `heading`, `left`, `right` (`label`, `verdict`, `detail`, `tone`, `at`) |
| `EndCard` | product, tagline, lines, fictitious-data footnote | `product`, `tagline`, `lines`, `footnote` |
| `CaptionBar`, `SectionTag`, `TitleCard` | caption, section tag, dark part title | `text`/children, `on`, `off` |
| `Ring`, `Mark`, `Chip`, `Redact` | highlight a region, a phrase, a change, a removed value | `on`, `off` |
| `Whip`, `Behind` | pan between shots; push a shot back behind a card | `at`, `from`, `to`; `p` |

`EntityGraph`'s `camera` zooms about a centre point and never pulls empty space into the frame, but any zoom above 1 crops the outer columns. Leave a margin with `colX` (the example puts its first column at 100 px and its last ends 100 px from the edge, so a 1.12 zoom keeps every node) and check the scene's stills.

A node with `reach: {at}` shows greyed with "not reachable" until `at`, then turns red; `reach.hiddenUntil` keeps it off screen until then (a new role). `litPaths` turns every edge of a path red when its last node lights.

## Restyling for a real product

Change `theme.ts` (colours, sizes), replace `ProductMark` in `Screens.tsx` with the product's mark, and rebuild `ProductPage` to look like the product's own layout from a saved page. Keep vendor consoles neutral: a recognisable vendor's styling or logo implies an endorsement the film does not have.

## Rendering

- `npx tsc --noEmit` before every render.
- `scripts/stills.mjs` for stills of chosen scenes at their key moments, before any full render.
- `scripts/render.mjs` for the master, the voice-only cut without captions, optional scene files and the share copy. It refuses to overwrite, snapshots `src/` into the render folder, and resumes an interrupted render only when the source and the audio build are unchanged.
- On Apple silicon, `Config.setChromiumOpenGlRenderer('angle')` in `remotion.config.ts` renders about three times faster.
