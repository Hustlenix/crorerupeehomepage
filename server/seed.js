import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { db } from './db.js';
import { GENESIS_BLOCK } from './rules.js';
import { renderPixelsPng } from './png.js';

// Only seed when run directly — never when imported (e.g. by the test runner).
const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (!isMain) process.exit(0);

const __dirname = dirname(fileURLToPath(import.meta.url));
const uploadsDir = join(__dirname, 'uploads');
mkdirSync(uploadsDir, { recursive: true });

const HOUSE_OWNER = 'Canvas Landmarks';
const HOUSE_CONTACT = 'house@crorerupeehomepage.com';

// ---------------- pixel art ----------------
// each grid: rows of palette letters; '.' = transparent; cell = block size in canvas px

const RICKSHAW = {
  palette: { Y: [255, 204, 0], K: [26, 26, 26], G: [150, 150, 150], W: [245, 245, 245], B: [43, 90, 160], R: [200, 40, 40] },
  grid: [
    '....YYYYYYYYYYYYYYYYYYYYYYYY....',
    '...YYYYYYYYYYYYYYYYYYYYYYYYYY...',
    '..YYYYYYYYYYYYYYYYYYYYYYYYYYYY..',
    '..YYYYYYYYYYYYYYYYYYYYYYYYYYYY..',
    '..YYYYYBBBBBBBYYYYYYYBBBBBBBY...',
    '..YYYYBBBBBBBBBBBBBBBBBBBBBBB...',
    '..YBBBBBBBBBBBBBBBBBBBBBBBBBB...',
    '..YBBWWWWWWWWWWWWWWWWWWWWWWB....',
    '..YBBWWWWWWWWWWWWWWWWWWWWWWB....',
    '..YBBWWWWWWWWWWWWWWWWWWWWWWB....',
    '..YBBWWWWWWWWWWWWWWWWWWWWWWB....',
    '...BBWWWWWWWWWWWWWWWWWWWWWWB....',
    '...BBBBBBBBBBBBBBBBBBBBBBBBB....',
    '..YYYYYYYYYYYYYYYYYYYYYYYYYY....',
    '.YYYGGGYYYYYYYYYYYYYYYYYYYYYY...',
    'YYYGGGYYYYYYYYYYYYYYYYYYYYYYYY..',
    'YYYGGGYYYYYYYYYYYYYYYYYYYYYYYY..',
    '..YYYYYYYYYYYYYYYYYYYYYYYYYY....',
    '...KKKKK......KKKKK......KKKK...',
    '..KKKKKKK....KKKKKKK....KKKKK...',
    '.KKKKKKKKK..KKKKKKKKK..KKKKKKK..',
    '.KKGKKGKKK..KKGKKGKKK..KKGKKGKK.',
    '.KKGKKGKKK..KKGKKGKKK..KKGKKGKK.',
    '.KKKKKKKKK..KKKKKKKKK..KKKKKKKK.',
  ],
};

const ROCKET = {
  palette: { W: [240, 240, 245], K: [30, 30, 40], O: [255, 120, 20], Y: [255, 200, 40], R: [214, 40, 40], G: [120, 130, 145], B: [80, 140, 220] },
  grid: [
    '...........WWWW...........',
    '...........WWWW...........',
    '..........WWWWWW..........',
    '.........WWWWWWWW.........',
    '........WWWWWWWWWW........',
    '.......WWWWWWWWWWWW.......',
    '......WWWWWWWWWWWWWW......',
    '.....WWWWWWWWWWWWWWWW.....',
    '.....WWWWWWKWWKWWWWWW.....',
    '.....WWWWWWKWWKWWWWWW.....',
    '.....WWWWWWKWWKWWWWWW.....',
    '.....WWWWWWKWWKWWWWWW.....',
    '.....WWWWWWWWWWWWWWWW.....',
    '.....WWWWWWWWWWWWWWWW.....',
    '.....WWWWWWWWWWWWWWWW.....',
    '.....RRRRRRRRRRRRRRRR.....',
    '....RRRRRRRRRRRRRRRRRR....',
    '...RRRRRRRRRRRRRRRRRRRR...',
    '..RRRRRRRRRRRRRRRRRRRRRR..',
    '..GGGGGGGGGGGGGGGGGGGGGG..',
    '...GGGGGGGGGGGGGGGGGGGG...',
    '....GGGGGGGGGGGGGGGGGG....',
    '......OOOOOOOOOOOOOO......',
    '.......OOOOOOOOOOOO.......',
    '........OOOOOOOOOO........',
    '........OOOOOOOOOO........',
    '.........OOOOOOOO.........',
    '..........OOOOOO..........',
    '..........YYYYYY..........',
    '.........YYYYYYYY.........',
    '.........YYYYYYYY.........',
    '........YYYYYYYYYY........',
    '.......YYYYYYYYYYYY.......',
    '......YYYYYYYYYYYYYY......',
    '......YYYYYYYYYYYYYY......',
    '.....YYYYYYYYYYYYYYYY.....',
    '....YYYYYYYYYYYYYYYYYY....',
    '....YYYYYYYYYYYYYYYYYY....',
    '...YYYYYYYYYYYYYYYYYYYY...',
    '..YYYYYYYYYYYYYYYYYYYYYY..',
    '..YYYYYYYYYYYYYYYYYYYYYY..',
    '...YYYYYYYYYYYYYYYYYYYY...',
    '....YYYYYYYYYYYYYYYYYY....',
    '.....YYYYYYYYYYYYYYYY.....',
  ],
};

const CHAI = {
  palette: { W: [250, 250, 250], T: [139, 90, 43], S: [232, 220, 200], K: [40, 30, 20], G: [190, 190, 195] },
  grid: [
    '................',
    '..G......G......',
    '..GG....GG......',
    '..GG....GG......',
    '...GG..GG.......',
    '....GGGG........',
    '.....GG.........',
    '................',
    '.....TTTT.......',
    '....TTTTTT......',
    '...TTTTTTTT.....',
    '..TTTTTTTTTT....',
    '..TKKKKKKKKTT...',
    '..TKKTTTTTKKT...',
    '..TTTTTTTTTT....',
    '...TTTTTTTT.....',
    '....WWWWWW......',
    '...WWWWWWWW.....',
    '..WWWWWWWWWW....',
    '..WWWWWWWWWW....',
    '...SSSSSSSS.....',
    '....SSSSSS......',
    '..SSSSSSSSSS....',
    '.SSSSSSSSSSSS...',
  ],
};

const UPI = {
  palette: { U: [79, 70, 229], W: [255, 255, 255], K: [30, 30, 60] },
  grid: [
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUWWWWWWWWWWWWWWWWWWWWWWUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
    'UUUUUUUUUUUUUUUUUUUUUUUUUUUU',
  ],
};

const CRICKET = {
  palette: { G: [120, 190, 90], B: [200, 150, 70], W: [255, 250, 240], R: [210, 50, 50], K: [60, 40, 20] },
  grid: [
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
  ],
};

const FLAG = {
  palette: { S: [255, 153, 51], G: [19, 136, 8], W: [255, 255, 255], K: [30, 40, 90] },
  grid: [
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
    'GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
  ],
};

const TAJ = {
  palette: { M: [245, 230, 211], D: [203, 180, 154], K: [90, 70, 50], G: [150, 190, 110] },
  grid: [
    '................................',
    '...........KKKKKKKK............',
    '..........KKKKKKKKKK...........',
    '.........KKKKKKKKKKKK..........',
    '.........KKKKKKKKKKKK..........',
    '.........KKKKKKKKKKKK..........',
    '........MMMMMMMMMMMMMM.........',
    '.......MMMMMMMMMMMMMMM.........',
    '.......MMMMMMMMMMMMMMM.........',
    '......MMMMMMMMMMMMMMMM.........',
    '......MMMMMMMMMMMMMMMM.........',
    '.....MMMMMMMMMMMMMMMMMM........',
    '....MMMMMMMMM....MMMMMMMMM.....',
    '...MMMMMMMMMM....MMMMMMMMMM....',
    '..MMMMMMMMMMM....MMMMMMMMMMM...',
    '.MMMMMMMMMMMMM..MMMMMMMMMMMMM..',
    '..MMMDMMMMMMM....MMMMMMMDMMM...',
    '..MMDDMMMMMMM....MMMMMMMDDMMM..',
    '.MMDDMMMMMMM......MMMMMMMDDMM..',
    '.MMMDMMMMMM........MMMMMMDMMM..',
    'MMMMMMMMMM..........MMMMMMMMMM.',
    'DDDDDDDDDD..........DDDDDDDDDD.',
    '..MMMMMMM............MMMMMMM...',
    '..MMMMMMM............MMMMMMM...',
    '..MMMMMMM............MMMMMMM...',
    '..MMMMMMM............MMMMMMM...',
    '..GGGGGGG............GGGGGGG...',
    '.GGGGGGGGGGGGGGGGGGGGGGGGGGGGG.',
  ],
};

const SAMOSA = {
  palette: { T: [217, 164, 65], D: [160, 111, 31], R: [176, 48, 48], K: [50, 35, 15] },
  grid: [
    '..........DD..........',
    '.........DDDD.........',
    '........DDDDDD........',
    '.......DDDDDDDD.......',
    '......DDDDDDDDDD......',
    '......TTTTTTTTTT......',
    '.....TTTTTTTTTTTT.....',
    '.....TTTTTTTTTTTT.....',
    '....TTTTTTTTTTTTTT....',
    '....TTTTTTTTTTTTTT....',
    '....TTTTTTTTTTTTTT....',
    '....TTTTTTTTTTTTTT....',
    '....TTTTTTTTTTTTTT....',
    '....TTTTTTTTTTTTTT....',
    '.....TTTTTTTTTTTT.....',
    '.....TTTTTTTTTTTT.....',
    '......TTTTTTTTTT......',
    '......TTTTTTTTTT......',
    '.......TTTTTTTT.......',
    '.......TTTTTTTT.......',
    '........TTTTTT........',
    '........RRRRRR........',
    '.......RRRRRRRR.......',
    '......RRRRRRRRRR......',
  ],
};

const ELEPHANT = {
  palette: { E: [154, 163, 173], D: [124, 133, 143], K: [40, 42, 48], P: [230, 168, 200], W: [250, 250, 250] },
  grid: [
    '....EEEE..............EEEE........',
    '...EEEEEE............EEEEEE.......',
    '...EEEEEE...........EEEEEEE.......',
    '..EEEEEEEE........EEEEEEEEE.......',
    '..EEEEEEEEEE....EEEEEEEEEEEE......',
    '..EEEEEEEEEEEEEEEEEEEEEEEEE.......',
    '..EEEEEEEEEEEEEEEEEEEEEEEE........',
    '..EEEEEEEEEEEEEEEEEEEEEEEE........',
    '...EEEEEEEEEEEEEEEEEEEEEEE........',
    '...EEEEEEEEEEEEEEEEEEEEEEE........',
    '....EEEEEEEEEEEEEEEEEEEEE.........',
    '....EEEEEEEEEEEEEEEEEEEEE.........',
    '.....EEEEEEEEEEEEEEEEEEEE.........',
    '.....EEEEEEEEEEEEEEEEEEEE.........',
    '.....DDDEEEEEEEEEEEEEDDD..........',
    '.....DDDDEEEEEEEEEEEDDDD..........',
    '.....DDDDEEEEEEEEEEEDDDD..........',
    '.....EEEDEEEEEEEEEEEDEEE..........',
    '.....EEEEDEEEEEEEEEDEEEE..........',
    '......EEEEDEEEEEEEDEEEE...........',
    '......EEEEEDEEEEEDEEEEE...........',
    '......EEEEEEEEEEEEEEEEE...........',
    '.......EEEEEEEEEEEEEEEE...........',
    '.......EEEEEEEEEEEEEEEE...........',
    '........EEEEEEEEEEEEEEE...........',
    '........EEEEEEEEEEEEEEEE..........',
    '.........EEEEEEEEEEEEEEEE.........',
    '.........KKEEEEEEEEEEKK...........',
    '..........KEEEEEEEEEEKK...........',
    '..........KEEEEEEEEEEKK...........',
    '...........EEEEEEEEEE............',
    '..........KEEEEEEEEEEK............',
    '.........KKEEEEEEEEEEK............',
    '........KKKEEEEEEEEEK............',
    '.......KKK..KKKKKK..K............',
    '......KKK...KKKKKK..KK...........',
  ],
};

const TRAIN = {
  palette: { C: [200, 220, 235], K: [35, 40, 50], W: [250, 250, 250], Y: [255, 190, 40], R: [210, 50, 50], G: [90, 100, 115] },
  grid: [
    '......CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '.....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '....CWWWWCWWWWCWWWWCWWWWCWWWWCWWWWCWWW',
    '....CWWWWCWWWWCWWWWCWWWWCWWWWCWWWWCWWW',
    '....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '....CYYYYCYYYYCYYYYCYYYYCYYYYCYYYYCYYY',
    '....CYYYYCYYYYCYYYYCYYYYCYYYYCYYYYCYYY',
    '....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    '....KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '....KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '...KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '..KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
    '.GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG',
  ],
};

// ---------------- seed ----------------

function writePng(name, buffer) {
  const p = join(uploadsDir, name);
  writeFileSync(p, buffer);
  return name;
}

const count = db.prepare('SELECT COUNT(*) AS n FROM areas').get().n;
if (count > 0) {
  console.log(`Database already has ${count} areas. Skipping seed.`);
  process.exit(0);
}

function seedArea({ x, y, w, h, ownerName, contact, kind, color, emoji, textContent, link, imagePath, isHouse, createdDaysAgo }) {
  const pixels = w * h;
  const created = createdDaysAgo ? new Date(Date.now() - createdDaysAgo * 86400000).toISOString() : new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO areas (x, y, w, h, pixels, owner_name, contact, kind, color, emoji, text_content, link, image_path, is_house, purchase_price, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(x, y, w, h, pixels, ownerName, contact, kind, color ?? null, emoji ?? null, textContent ?? null, link ?? null, imagePath ?? null, isHouse ? 1 : 0, pixels * 10, created);
  return Number(info.lastInsertRowid);
}

function seedLandmark(name, art, x, y, cell, days) {
  const w = art.grid[0].length * cell;
  const h = art.grid.length * cell;
  const png = renderPixelsPng({ width: w, height: h, cells: art.grid, scale: cell, palette: art.palette });
  const file = writePng(`landmark-${name}.png`, png);
  seedArea({ x, y, w, h, ownerName: HOUSE_OWNER, contact: HOUSE_CONTACT, kind: 'image', imagePath: file, isHouse: true, createdDaysAgo: days });
  return w * h;
}

// genesis block — house-owned, reserved top-left, the oldest thing on the canvas
seedArea({
  ...GENESIS_BLOCK,
  ownerName: 'The Genesis Block',
  contact: 'genesis@crorerupeehomepage.com',
  kind: 'text',
  color: '#1e293b',
  textContent: 'THE GENESIS BLOCK — the first 10,000 pixels of Indian internet history',
  isHouse: true,
  createdDaysAgo: 30,
});

// landmarks appear over the last month — scrub the time machine to watch the canvas come alive
let landmarkPx = 0;
landmarkPx += seedLandmark('rickshaw', RICKSHAW, 250, 250, 6, 21);
landmarkPx += seedLandmark('rocket', ROCKET, 750, 180, 6, 19);
landmarkPx += seedLandmark('chai', CHAI, 1150, 320, 6, 17);
landmarkPx += seedLandmark('upi', UPI, 1500, 200, 6, 15);
landmarkPx += seedLandmark('cricket', CRICKET, 1950, 260, 6, 13);
landmarkPx += seedLandmark('flag', FLAG, 2450, 200, 6, 11);
landmarkPx += seedLandmark('taj', TAJ, 2840, 600, 6, 9);
landmarkPx += seedLandmark('samosa', SAMOSA, 600, 800, 6, 7);
landmarkPx += seedLandmark('elephant', ELEPHANT, 1600, 800, 8, 5);
landmarkPx += seedLandmark('train', TRAIN, 2250, 720, 6, 3);

// house text banners
seedArea({ x: 700, y: 1500, w: 13 * 6 * 14 - 14, h: 7 * 14 + 12, ownerName: HOUSE_OWNER, contact: HOUSE_CONTACT, kind: 'text', color: '#14142e', textContent: '1 CRORE PIXELS', isHouse: true, createdDaysAgo: 2 });
seedArea({ x: 800, y: 2100, w: 23 * 6 * 12 - 12, h: 7 * 12 + 12, ownerName: HOUSE_OWNER, contact: HOUSE_CONTACT, kind: 'text', color: '#14142e', textContent: 'THE CRORE RUPEE HOMEPAGE', isHouse: true, createdDaysAgo: 2 });
seedArea({ x: 950, y: 2600, w: 18 * 6 * 14 - 14, h: 7 * 14 + 12, ownerName: HOUSE_OWNER, contact: HOUSE_CONTACT, kind: 'text', color: '#14142e', textContent: 'CLAIM YOUR PIXELS', isHouse: true, createdDaysAgo: 2 });

const px = db.prepare('SELECT COALESCE(SUM(pixels),0) AS px, COUNT(*) AS n FROM areas').get();
console.log(`Seeded genesis block + ${px.n - 1} landmarks (${px.px.toLocaleString('en-IN')} pixels, ${((px.px / 10000000) * 100).toFixed(1)}% of the canvas — house-owned, excluded from leaderboards).`);