import { deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function hexToRgb(hex, fallback = [148, 163, 184]) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

const IMAGE_AREA_RGB = [203, 208, 224]; // neutral slate for image areas
const EMPTY_RGB = [250, 250, 252];

export function renderCanvasPng({ width, height, areas, highlightAreaId = null }) {
  const sw = width / 3200;
  const sh = height / 3125;
  const rgba = Buffer.alloc(width * height * 4);

  const fill = (x0, y0, x1, y1, rgb) => {
    const cx0 = Math.max(0, Math.floor(x0));
    const cy0 = Math.max(0, Math.floor(y0));
    const cx1 = Math.min(width, Math.ceil(x1));
    const cy1 = Math.min(height, Math.ceil(y1));
    for (let y = cy0; y < cy1; y++) {
      for (let x = cx0; x < cx1; x++) {
        const i = (y * width + x) * 4;
        rgba[i] = rgb[0];
        rgba[i + 1] = rgb[1];
        rgba[i + 2] = rgb[2];
        rgba[i + 3] = 255;
      }
    }
  };

  fill(0, 0, width, height, EMPTY_RGB);

  for (const a of areas) {
    if (a.content_removed) continue;
    const rgb = a.kind === 'image' ? IMAGE_AREA_RGB : hexToRgb(a.color);
    fill(a.x * sw, a.y * sh, (a.x + a.w) * sw, (a.y + a.h) * sh, rgb);
  }

  if (highlightAreaId !== null) {
    const a = areas.find((x) => x.id === highlightAreaId);
    if (a && !a.content_removed) {
      const rgb = [220, 38, 38];
      const bx = a.x * sw;
      const by = a.y * sh;
      const bw = Math.max(1, a.w * sw);
      const bh = Math.max(1, a.h * sh);
      const t = Math.max(1, Math.round(Math.min(sw, sh) * 3));
      fill(bx, by, bx + bw, by + t, rgb);
      fill(bx, by + bh - t, bx + bw, by + bh, rgb);
      fill(bx, by, bx + t, by + bh, rgb);
      fill(bx + bw - t, by, bx + bw, by + bh, rgb);
    }
  }

  const raw = Buffer.alloc((width * 3 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      raw[o++] = rgba[i];
      raw[o++] = rgba[i + 1];
      raw[o++] = rgba[i + 2];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}