import {cancelRender, continueRender, delayRender} from 'remotion';
import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';

// Inter (variable weight, Latin) from the npm package, bundled with the project, so a render
// never depends on the network and looks the same on every machine. Licence: SIL OFL 1.1,
// in node_modules/@fontsource-variable/inter/LICENSE.
export const FONT = 'InterVideo';

const handle = delayRender('Loading Inter');
const face = new FontFace(FONT, `url(${interUrl}) format('woff2')`, {weight: '100 900'});
face
  .load()
  .then(() => {
    (document.fonts as unknown as {add: (f: FontFace) => void}).add(face);
    continueRender(handle);
  })
  .catch((err) => cancelRender(err));
