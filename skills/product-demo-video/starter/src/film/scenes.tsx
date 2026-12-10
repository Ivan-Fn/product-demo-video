import type {SceneDef} from '../Film';

// Your film's scenes. Write one component per scene id in narration.json, register it below,
// and switch src/scenes.tsx from EXAMPLE_SCENES to FILM_SCENES. ../example/scenes.tsx shows
// every component and the patterns to copy (anchors on narrated words, first element by 0.2 s,
// whips between scenes).
//
//   const Change = ({t}: {t: number}) => {
//     const T = useScene('s02');
//     ...
//   };
//
//   export const FILM_SCENES: Record<string, SceneDef> = {
//     s02: {Visual: Change, caption: ["One new role on the agent's login.", 0.8]},
//   };

export const FILM_SCENES: Record<string, SceneDef> = {};
