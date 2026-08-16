export const CANVAS_W = 3200;
export const CANVAS_H = 3125;
export const TOTAL_PIXELS = CANVAS_W * CANVAS_H; // 10,000,000 = 1 crore
export const PIXEL_PRICE = 10; // Rs. per pixel, initial sale
export const MIN_SELECT = 10; // minimum rectangle side in pixels
export const EDIT_FEE_PER_PIXEL = 1; // Rs. per pixel edited
export const RESALE_FEE_RATE = 0.25; // platform keeps 25% of resale
export const MAX_AREA_PIXELS = 250 * 250; // sanity cap: 62,500 px (Rs. 6,25,000)
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const CANVAS_STR = `${CANVAS_W} \u00d7 ${CANVAS_H}`;
export const CRORE = TOTAL_PIXELS / 10000000;

export function rectPixels(x, y, w, h) {
  return w * h;
}

export function rectPrice(x, y, w, h) {
  return w * h * PIXEL_PRICE;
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