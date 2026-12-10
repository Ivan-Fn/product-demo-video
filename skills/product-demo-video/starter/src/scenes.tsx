import type {SceneDef} from './Film';
import {EXAMPLE_SCENES} from './example/scenes';

// The scene registry: one entry per scene id in narration.json and timing.json.
// For a new film, write scenes in their own folder (src/film/scenes.tsx) and point this at
// them. Keep the example folder: it is the reference for every component.
export const SCENES: Record<string, SceneDef> = EXAMPLE_SCENES;
