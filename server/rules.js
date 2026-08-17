export const CANVAS_W = 3200;
export const CANVAS_H = 3125;
export const TOTAL_PIXELS = CANVAS_W * CANVAS_H; // 10,000,000 = 1 crore
export const PIXEL_PRICE = 10; // Rs. per pixel, initial sale (static content)
export const ANIMATED_PIXEL_PRICE = 30; // Rs. per pixel, animated GIF zones
export const MIN_SELECT = 10; // minimum rectangle side in pixels
export const EDIT_FEE_PER_PIXEL = 1; // Rs. per pixel edited
export const RESALE_FEE_RATE = 0.25; // platform keeps 25% of resale
export const MAX_AREA_PIXELS = 250 * 250; // sanity cap: 62,500 px (Rs. 6,25,000)
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const GENESIS_BLOCK = { x: 0, y: 0, w: 100, h: 100 }; // reserved top-left 100x100
export const LISTING_TTL_DAYS = 45; // auto-delist after 45 days
export const FLAG_AUTO_HIDE_THRESHOLD = 5; // 5+ reports hides content instantly
export const FOUNDER_BADGE_LIMIT = 100; // first 100 areas get a permanent Founder badge
export const WALL_OF_FAME_SIZE = 5;
export const AUCTION_GUARD_FRACTION = 0.99; // sales halt at 99% — final 1% is auctioned live
export const KINDS = ['color', 'emoji', 'text', 'image', 'gif'];
export const HOUSE_OWNER = 'Canvas Landmarks'; // house-seeded landmark owner (excluded from leaderboards/revenue/founder)

export const PROFANITY_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'cunt', 'dick', 'pussy', 'whore', 'slut', 'bastard',
  'bhenchod', 'madarchod', 'chutiya', 'gandu', 'haramkhor', 'randi', 'lund', 'kamina', 'behenchod',
];

export const BANNED_KEYWORDS = [
  // political ads — banned to keep the monument neutral
  'bjp', 'congress', 'aap', 'tmc', 'dmk', 'rss', 'modi', 'rahul gandhi', 'kejriwal', 'namo',
  // gambling, betting, loans — banned, they cheapen the monument
  'casino', 'gambling', 'satta', 'matka', 'poker', 'lottery', 'jackpot', 'roulette', 'betting',
  'loan', 'lending', 'payday', 'emi', 'credit card', 'gold loan', 'personal loan', 'instant loan',
];

function wordBoundaryRe(word) {
  return new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
}

function textMatchesAny(text, words) {
  const t = ' ' + text.toLowerCase().replace(/\s+/g, ' ').trim() + ' ';
  return words.find((w) => wordBoundaryRe(w).test(t));
}

export function checkTextPolicy(text) {
  if (!text) return null;
  const profane = textMatchesAny(text, PROFANITY_WORDS);
  if (profane) return `That contains a blocked word. Keep it family-friendly — this is internet history.`;
  const banned = textMatchesAny(text, BANNED_KEYWORDS);
  if (banned) return `That content isn't allowed on the canvas (no political ads, gambling or loan pitches).`;
  return null;
}

export const CANVAS_STR = `${CANVAS_W} \u00d7 ${CANVAS_H}`;
export const CRORE = TOTAL_PIXELS / 10000000;

export function rectPixels(x, y, w, h) {
  return w * h;
}

export function pixelPrice(kind) {
  return kind === 'gif' ? ANIMATED_PIXEL_PRICE : PIXEL_PRICE;
}

export function rectPrice(x, y, w, h, kind) {
  return w * h * pixelPrice(kind);
}

export function validateKind(kind) {
  return KINDS.includes(kind);
}

export function editPrice(area) {
  return area.pixels * EDIT_FEE_PER_PIXEL;
}

export function resaleSplit(price) {
  const fee = Math.floor(price * RESALE_FEE_RATE);
  return { platformFee: fee, sellerShare: price - fee };
}

export function rectsOverlap(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

export function validateRect(rect) {
  const errors = [];
  if (!Number.isInteger(rect.x) || !Number.isInteger(rect.y) || !Number.isInteger(rect.w) || !Number.isInteger(rect.h)) {
    errors.push('Coordinates must be integers.');
  }
  if (rect.x < 0 || rect.y < 0 || rect.w < MIN_SELECT || rect.h < MIN_SELECT) {
    errors.push(`Selection must start at (0,0) or later and be at least ${MIN_SELECT}\u00d7${MIN_SELECT}.`);
  }
  if (rect.x + rect.w > CANVAS_W || rect.y + rect.h > CANVAS_H) {
    errors.push('Selection must stay inside the canvas.');
  }
  const px = rectPixels(rect.x, rect.y, rect.w, rect.h);
  if (px > MAX_AREA_PIXELS) {
    errors.push(`Areas larger than ${MAX_AREA_PIXELS} pixels are not allowed (Rs. ${rectPrice(rect.x, rect.y, rect.w, rect.h).toLocaleString('en-IN')}).`);
  }
  return { errors, pixels: px, price: rectPrice(rect.x, rect.y, rect.w, rect.h) };
}

export function fmtINR(n) {
  return '\u20B9' + Math.round(n).toLocaleString('en-IN');
}