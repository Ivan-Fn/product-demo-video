import {Config} from '@remotion/cli/config';

// JPEG frames at high quality: UI text and thin lines show artefacts at the default quality of 80.
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setCodec('h264');
Config.setCrf(16);
// On Apple silicon, GPU rendering through ANGLE was about three times faster with the same pixels.
// Uncomment it there; leave it off on Linux servers without a GPU.
// Config.setChromiumOpenGlRenderer('angle');
