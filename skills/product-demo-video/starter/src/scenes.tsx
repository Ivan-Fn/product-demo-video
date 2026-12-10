import type {SceneDef} from './Film';
import {EXAMPLE_SCENES} from './example/scenes';

// The scene registry: one entry per scene id in narration.json and timing.json.
// For a new film, write the scenes in src/film/scenes.tsx and change this line to
//   export const SCENES: Record<string, SceneDef> = FILM_SCENES;
// with `import {FILM_SCENES} from './film/scenes';`. Keep the example folder: it is the
// reference for every component.
export const SCENES: Record<string, SceneDef> = EXAMPLE_SCENES;
