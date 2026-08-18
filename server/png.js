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

export function encodePng(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      raw[o++] = rgb[i];
      raw[o++] = rgb[i + 1];
      raw[o++] = rgb[i + 2];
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

export function hexToRgb(hex, fallback = [148, 163, 184]) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

const IMAGE_AREA_RGB = [203, 208, 224]; // neutral slate for image areas
const EMPTY_RGB = [250, 250, 252];

// draws into a flat RGB buffer; rgba is an RGB buffer of width*height*3
export function makeSurface(width, height) {
  const buf = Buffer.alloc(width * height * 3);
  return {
    w: width,
    h: height,
    buf,
    fillRect(x0, y0, x1, y1, rgb, alpha = 1) {
      const cx0 = Math.max(0, Math.floor(x0));
      const cy0 = Math.max(0, Math.floor(y0));
      const cx1 = Math.min(width, Math.ceil(x1));
      const cy1 = Math.min(height, Math.ceil(y1));
      for (let y = cy0; y < cy1; y++) {
        for (let x = cx0; x < cx1; x++) {
          const i = (y * width + x) * 3;
          if (alpha >= 1) {
            buf[i] = rgb[0];
            buf[i + 1] = rgb[1];
            buf[i + 2] = rgb[2];
          } else {
            buf[i] = Math.round(rgb[0] * alpha + buf[i] * (1 - alpha));
            buf[i + 1] = Math.round(rgb[1] * alpha + buf[i + 1] * (1 - alpha));
            buf[i + 2] = Math.round(rgb[2] * alpha + buf[i + 2] * (1 - alpha));
          }
        }
      }
    },
    png() {
      return encodePng(width, height, buf);
    },
  };
}

export function renderCanvasPng({ width, height, areas, highlightAreaId = null }) {
  const sw = width / 3200;
  const sh = height / 3125;
  const s = makeSurface(width, height);

  s.fillRect(0, 0, width, height, EMPTY_RGB);

  for (const a of areas) {
    if (a.content_removed) continue;
    const rgb = a.kind === 'image' ? IMAGE_AREA_RGB : hexToRgb(a.color);
    s.fillRect(a.x * sw, a.y * sh, (a.x + a.w) * sw, (a.y + a.h) * sh, rgb);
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
      s.fillRect(bx, by, bx + bw, by + t, rgb);
      s.fillRect(bx, by + bh - t, bx + bw, by + bh, rgb);
      s.fillRect(bx, by, bx + t, by + bh, rgb);
      s.fillRect(bx + bw - t, bx + bw, bx + t, by + bh, rgb);
    }
  }

  return s.png();
}

// ---------------- 5x7 bitmap font (classic, public-domain style) ----------------
// each glyph is 7 rows of 5 bits; '#' = ink
const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  '4': ['#...#', '#...#', '#...#', '#####', '....#', '....#', '....#'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  ',': ['.....', '.....', '.....', '.....', '.....', '..#..', '.#...'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '\u20B9': ['.####', '.#...', '#####', '.#...', '#####', '.#...', '.#...'],
};

function glyphRows(ch) {
  return GLYPHS[ch] || GLYPHS[' '];
}

// draws text centered horizontally at given baseline row (top-left y = baselineY)
export function drawText(surface, text, { x, y, scale, color = [255, 255, 255], outline = [0, 0, 0] }) {
  const adv = 6 * scale;
  const chars = String(text).toUpperCase().split('');
  const total = chars.length * adv - scale;
  let cx = Math.round(x - total / 2);

  for (let ci = 0; ci < chars.length; ci++) {
    const rows = glyphRows(chars[ci]);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (rows[r][c] !== '#') continue;
        const px = cx + ci * adv + c * scale;
        const py = y + r * scale;
        if (outline) {
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            surface.fillRect(px + dx, py + dy, px + dx + scale, py + dy + scale, outline);
          }
        }
        surface.fillRect(px, py, px + scale, py + scale, color);
      }
    }
  }
  return { width: total, height: 7 * scale };
}

export function textWidth(text, scale) {
  return String(text).length * 6 * scale - scale;
}

// ---------------- Brag plate: Million Dollar Homepage-style grid —
// clean rectangle with prominent area number, matching the MDHM ad-grid aesthetic.
export function renderBragPlate({ width, height, areas, areaId, pixelsText, subText }) {
  const s = makeSurface(width, height);
  const bg = [255, 255, 255];
  s.fillRect(0, 0, width, height, bg);

  const a = areas.find((x) => x.id === areaId);
  if (a && !a.content_removed) {
    // draw every other area as a faint grey grid cell (MDHM grid style)
    const gx = 0.12;
    for (const other of areas) {
      if (other.content_removed || other.id === areaId) continue;
      s.fillRect(other.x * width / 3200, other.y * height / 3125,
        (other.x + other.w) * width / 3200, (other.y + other.h) * height / 3125,
        [240, 240, 245], gx);
    }
    // target area: solid colour with thin border (like MDHM ad block)
    const bw = Math.max(1, a.w * width / 3200);
    const bh = Math.max(1, a.h * height / 3125);
    const rgb = a.kind === 'image' ? [255, 153, 51] : (a.color ? hexToRgb(a.color) : [255, 153, 51]);
    s.fillRect(a.x * width / 3200, a.y * height / 3125,
      a.x * width / 3200 + bw, a.y * height / 3125 + bh, rgb);
    // thin gold border (1px equivalent at this scale)
    const g = Math.round(Math.min(width / 3200, height / 3125));
    const borderCol = [250, 204, 21];
    s.fillRect(a.x * width / 3200 - g, a.y * height / 3125 - g,
      a.x * width / 3200 + bw + g * 2, a.y * height / 3125 + g, borderCol); // top
    s.fillRect(a.x * width / 3200 - g, a.y * height / 3125 + bh - g,
      a.x * width / 3200 + bw + g * 2, a.y * height / 3125 + bh + g, borderCol); // bottom
    s.fillRect(a.x * width / 3200 - g, a.y * height / 3125 - g,
      a.x * width / 3200 - g + g * 2, a.y * height / 3125 + bh + g * 2, borderCol); // left
    s.fillRect(a.x * width / 3200 + bw - g, a.y * height / 3125 - g,
      a.x * width / 3200 + bw + g, a.y * height / 3125 + bh + g * 2, borderCol); // right

// area number badge (top-left, like MDHM ad numbering)
    const badgeSz = Math.max(24, Math.floor(Math.min(width, height) / 20));
    const numStr = `#${a.id}`;
    const badgeY = a.y * height / 3125 - badgeSz - 6;
    const badgeX = a.x * width / 3200;
    // draw a dark rectangle as badge background
    s.fillRect(badgeX, badgeY, badgeX + badgeSz * (numStr.length * 1.6 + 4), badgeY + badgeSz, [10, 10, 20]);
    // draw the number on top using the built-in bitmap font
    drawText(s, numStr, { x: badgeX + badgeSz * 0.8, y: badgeY + badgeSz / 2 + 2, scale: Math.max(2, Math.floor(badgeSz / 8)) });

    // dark band behind the text for readability (bottom)
    const bandH = 80;
    s.fillRect(0, height - bandH, width, height, [10, 12, 30], 0.9);

    // pixel text
    const scale = Math.max(3, Math.floor(width / 420));
    const line1 = `I JUST BOUGHT ${String(pixelsText || '').toUpperCase()} PIXELS`;
    const line2 = (subText || 'OF INDIAN INTERNET HISTORY').toUpperCase();
    const y1 = height - bandH + 30;
    drawText(s, line1, { x: width / 2, y: y1, scale });
    drawText(s, line2, { x: width / 2, y: y1 + 9 * scale, scale });
  } else {
    s.fillRect(0, 0, width, height, [10, 12, 30]);
    const scale = Math.max(3, Math.floor(width / 420));
    drawText(s, 'INDIAN INTERNET HISTORY', { x: width / 2, y: height / 2 - 20, scale });
  }

  return s.png();
}

// render a raw pixel grid (each cell = scale x scale) to a PNG — used for seeded landmarks
export function renderPixelsPng({ width, height, cells, scale, palette }) {
  const s = makeSurface(width, height);
  for (let cy = 0; cy < cells.length; cy++) {
    const row = cells[cy];
    for (let cx = 0; cx < row.length; cx++) {
      const ch = row[cx];
      const rgb = palette[ch];
      if (!rgb) continue;
      s.fillRect(cx * scale, cy * scale, (cx + 1) * scale, (cy + 1) * scale, rgb);
    }
  }
  return s.png();
}