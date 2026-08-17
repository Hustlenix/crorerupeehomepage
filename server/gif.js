import { GifReader } from 'omggif';
import { encodePng } from './png.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Decodes an animated GIF into composited PNG frames + a manifest.
// Pure JS (omggif), no native deps. Frames are composited onto white.
export function processGif(buffer, opts = {}) {
  const { maxFrames = 60, maxDim = 400 } = opts;
  let reader;
  try {
    reader = new GifReader(buffer);
  } catch (e) {
    return { error: 'Not a valid GIF file.' };
  }
  const { width, height } = reader;
  if (width > maxDim || height > maxDim) {
    return { error: `GIF must be at most ${maxDim}x${maxDim}px (yours is ${width}x${height}).` };
  }
  if (reader.numFrames() > maxFrames) {
    return { error: `GIFs with more than ${maxFrames} frames are not allowed (yours has ${reader.numFrames()}).` };
  }
  if (reader.numFrames() < 2) {
    return { error: 'That GIF has only one frame — upload a real animation (or use a static image instead).' };
  }

  // composite frames per GIF disposal semantics
  let prev = null; // full RGBA canvas of the previous frame
  let prevPrev = null;
  const delays = [];
  const frameRgbs = [];

  for (let f = 0; f < reader.numFrames(); f++) {
    const info = reader.frameInfo(f);
    const base = new Uint8Array(width * height * 4); // transparent by default → white after composite
    if (f > 0) {
      if (info.disposal_type === 3) base.set(prevPrev);
      else base.set(prev);
    }

    const rgba = new Uint8Array(info.width * info.height * 4);
    reader.decodeAndBlitFrameRGBA(f, rgba);
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const si = (y * info.width + x) * 4;
        const a = rgba[si + 3];
        if (a === 0) continue;
        const di = ((y + info.y) * width + (x + info.x)) * 4;
        if (a === 255) {
          base[di] = rgba[si];
          base[di + 1] = rgba[si + 1];
          base[di + 2] = rgba[si + 2];
          base[di + 3] = 255;
        } else {
          const na = a / 255;
          base[di] = Math.round(rgba[si] * na + base[di] * (1 - na));
          base[di + 1] = Math.round(rgba[si + 1] * na + base[di + 1] * (1 - na));
          base[di + 2] = Math.round(rgba[si + 2] * na + base[di + 2] * (1 - na));
          base[di + 3] = 255;
        }
      }
    }

    // composite onto white
    const rgb = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height; i++) {
      const a = base[i * 4 + 3] / 255;
      rgb[i * 3] = Math.round(base[i * 4] * a + 255 * (1 - a));
      rgb[i * 3 + 1] = Math.round(base[i * 4 + 1] * a + 255 * (1 - a));
      rgb[i * 3 + 2] = Math.round(base[i * 4 + 2] * a + 255 * (1 - a));
    }

    delays.push(Math.max(20, info.delay * 10)); // GIF delay units are 1/100s
    frameRgbs.push(rgb);
    prevPrev = prev;
    prev = base;
  }

  // dedupe identical frames to save space
  const stored = [];
  const frameMap = frameRgbs.map((rgb) => {
    const key = rgb.toString('base64');
    let idx = stored.findIndex((s) => s.key === key);
    if (idx === -1) {
      idx = stored.length;
      stored.push({ key, png: encodePng(width, height, rgb) });
    }
    return idx;
  });

  return {
    stored,
    manifest: { w: width, h: height, frames: frameRgbs.length, delays, frameMap },
    error: null,
  };
}

export function writeGifArea(dir, buffer, opts) {
  const result = processGif(buffer, opts);
  if (result.error) return result;
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < result.stored.length; i++) {
    writeFileSync(join(dir, `f${i}.png`), result.stored[i].png);
  }
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(result.manifest));
  return {
    error: null,
    frameCount: result.manifest.frames,
    stored: result.stored.length,
    w: result.manifest.w,
    h: result.manifest.h,
  };
}