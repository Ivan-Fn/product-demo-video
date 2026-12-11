import type {ReactNode} from 'react';
import {Audio} from '@remotion/media';
import {AbsoluteFill, Series, staticFile, useCurrentFrame} from 'remotion';
import {FONT} from './fonts';
import {Background, CSS, CaptionBar} from './components/Stage';
import {FPS} from './theme';
import {type Timing, TimingContext, anchors, frames} from './timing';
import {SCENES} from './scenes';

// The master film and single-scene compositions. Scenes are listed in scenes.tsx; their order
// and lengths come from timing.json, so the picture always follows the audio build.

export type SceneDef = {
  /** The picture, drawn from `t`, the second on this scene's own timeline. */
  Visual: (p: {t: number}) => ReactNode;
  /**
   * One short caption and when it appears: a second, or a narrated word (with its occurrence
   * when the word repeats), so the caption follows the voice. Leave it out for no caption.
   */
  caption?: [string, number | string, number?];
};

export type FilmProps = {timing: Timing; showCaptions: boolean; audio: string | null};
export type SceneProps = FilmProps & {scene: string};

const Shell = ({timing, children}: {timing: Timing; children: ReactNode}) => (
  <TimingContext.Provider value={timing}>
    <AbsoluteFill className="film" style={{fontFamily: `${FONT}, system-ui, sans-serif`}}>
      <style>{CSS}</style>
      {children}
    </AbsoluteFill>
  </TimingContext.Provider>
);

const SceneBody = ({timing, id, showCaptions}: {timing: Timing; id: string; showCaptions: boolean}) => {
  const t = useCurrentFrame() / FPS;
  const def = SCENES[id];
  if (!def) throw new Error(`timing.json lists scene "${id}", but scenes.tsx has no scene by that id`);
  const {Visual, caption} = def;
  return (
    <AbsoluteFill>
      <Background offset={timing.scenes[id].offset} />
      <Visual t={t} />
      {showCaptions && caption ? <CaptionBar t={t} text={caption[0]} on={typeof caption[1] === 'number' ? caption[1] : anchors(timing, id).w(caption[1], caption[2])} /> : null}
    </AbsoluteFill>
  );
};

export const Film = ({timing, showCaptions, audio}: FilmProps) => (
  <Shell timing={timing}>
    <Series>
      {timing.order.map((id) => (
        <Series.Sequence key={id} durationInFrames={frames(timing.scenes[id].length)} name={id}>
          <SceneBody timing={timing} id={id} showCaptions={showCaptions} />
        </Series.Sequence>
      ))}
    </Series>
    {audio ? <Audio src={staticFile(audio)} /> : null}
  </Shell>
);

export const OneScene = ({timing, scene, showCaptions, audio}: SceneProps) => (
  <Shell timing={timing}>
    <SceneBody timing={timing} id={scene} showCaptions={showCaptions} />
    {audio ? <Audio src={staticFile(audio)} /> : null}
  </Shell>
);

/** Background only, for QA: what an empty frame looks like. */
export const BackgroundOnly = () => (
  <AbsoluteFill className="film">
    <Background />
  </AbsoluteFill>
);
