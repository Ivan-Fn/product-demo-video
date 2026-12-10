import './fonts';
import {Composition} from 'remotion';
import {BackgroundOnly, Film, type FilmProps, OneScene, type SceneProps} from './Film';
import {FPS, HEIGHT, WIDTH} from './theme';
import {type Timing, frames, totalFrames} from './timing';
import exampleTiming from './example/timing.json';

// Compositions:
//   Master      the whole film. Props: timing (from scripts/assemble-audio.mjs), showCaptions, audio
//               (a path under public/, or null for silence).
//   Scene       one scene alone. Same props plus `scene` (an id from timing.json).
//   Background  two seconds of empty stage, a reference for QA.
// scripts/render.mjs passes the props as a JSON file, so the timing of any audio version can
// be rendered without editing source. Studio opens on the example timing.

const timing = exampleTiming as unknown as Timing;
const common = {fps: FPS, width: WIDTH, height: HEIGHT};

export const Root = () => (
  <>
    <Composition
      id="Master"
      component={Film}
      {...common}
      durationInFrames={totalFrames(timing)}
      defaultProps={{timing, showCaptions: true, audio: null} satisfies FilmProps}
      calculateMetadata={({props}) => ({durationInFrames: totalFrames(props.timing)})}
    />
    <Composition
      id="Scene"
      component={OneScene}
      {...common}
      durationInFrames={frames(timing.scenes[timing.order[0]].length)}
      defaultProps={{timing, scene: timing.order[0], showCaptions: true, audio: null} satisfies SceneProps}
      calculateMetadata={({props}) => ({durationInFrames: frames(props.timing.scenes[props.scene].length)})}
    />
    <Composition id="Background" component={BackgroundOnly} {...common} durationInFrames={2 * FPS} />
  </>
);
