#!/usr/bin/env node
// A share copy that fits a chat or email attachment limit.
//
//   node share.mjs renders/v1/master.mp4 [--max-mb 24] [--width 1600] [--out file.mp4]
//
// Two-pass H.264 at the bitrate that lands under --max-mb (default 24, so the file stays under
// 25 MB with headroom), scaled to --width (1600x900 keeps UI text legible), AAC 96 kbit/s,
// faststart for streaming. render.mjs already makes this copy for every master; run share.mjs
// only for another size or another master. Refuses to overwrite: an existing copy is kept only
// if it is within --max-mb. Check one frame of the result at full size: small UI text is the
// first thing compression blurs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {die, ffmpeg, ffprobeDuration, parseArgs, positive, rel} from './lib/media.mjs';

export function shareCopy(input, {maxMb = 24, width = 1600, out} = {}) {
  const src = path.resolve(input);
  const dst = path.resolve(out ?? src.replace(/\.mp4$/, `-share-${width}.mp4`));
  if (fs.existsSync(dst)) {
    const mb = fs.statSync(dst).size / 1e6;
    if (mb > maxMb) die(`${rel(dst)} exists and is ${mb.toFixed(1)} MB, over the ${maxMb} MB limit; write the new copy to another --out`);
    console.log(`keep ${rel(dst)} (${mb.toFixed(1)} MB)`);
    return dst;
  }
  const dur = ffprobeDuration(src);
  const audioK = 96;
  // MB here is 10^6 bytes, the unit mail and chat limits use. 3% margin for container overhead.
  const videoK = Math.min(3500, Math.floor(((maxMb * 1e6 * 8) / dur / 1000) * 0.97 - audioK));
  if (videoK < 300) die(`${dur.toFixed(0)} s cannot fit in ${maxMb} MB at a legible bitrate (${videoK} kbit/s); raise --max-mb or lower --width`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdv-share-'));
  const log = path.join(tmp, 'pass');
  const common = ['-vf', `scale=${width}:-2:flags=lanczos`, '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-b:v', `${videoK}k`, '-passlogfile', log];
  ffmpeg(['-i', src, ...common, '-pass', '1', '-an', '-f', 'mp4', os.platform() === 'win32' ? 'NUL' : '/dev/null'], {overwrite: true});
  const part = path.join(tmp, 'share.mp4');
  ffmpeg(['-i', src, ...common, '-pass', '2', '-c:a', 'aac', '-b:a', `${audioK}k`, '-movflags', '+faststart', part]);
  const mb = fs.statSync(part).size / 1e6;
  if (mb > maxMb) {
    fs.rmSync(tmp, {recursive: true, force: true});
    die(`the share copy came out at ${mb.toFixed(1)} MB, over the ${maxMb} MB limit; lower --width or raise --max-mb`);
  }
  fs.copyFileSync(part, dst, fs.constants.COPYFILE_EXCL);
  fs.rmSync(tmp, {recursive: true, force: true});
  console.log(`${rel(dst)}: ${mb.toFixed(1)} MB, ${width} wide, video ${videoK} kbit/s`);
  return dst;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = parseArgs(process.argv.slice(2));
  if (!args._[0]) die('usage: share.mjs <master.mp4> [--max-mb 24] [--width 1600] [--out file.mp4]');
  shareCopy(args._[0], {maxMb: positive(args['max-mb'] ?? 24, 'max-mb'), width: positive(args.width ?? 1600, 'width'), out: args.out});
}
