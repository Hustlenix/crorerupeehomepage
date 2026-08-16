import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_W, CANVAS_H, TOTAL_PIXELS, PIXEL_PRICE, MIN_SELECT,
  rectPixels, rectPrice, editPrice, resaleSplit, rectsOverlap, validateRect,
} from './rules.js';

test('canvas math: 3200x3125 = 10,000,000 pixels', () => {
  assert.equal(CANVAS_W * CANVAS_H, 10000000);
  assert.equal(TOTAL_PIXELS, 10000000);
});

test('pricing: Rs.10/pixel', () => {
  assert.equal(PIXEL_PRICE, 10);
  assert.equal(rectPixels(0, 0, 100, 100), 10000);
  assert.equal(rectPrice(0, 0, 100, 100), 100000);
  assert.equal(rectPrice(0, 0, 3200, 3125), 100000000); // full canvas = Rs. 10 crore
});

test('edit fee: Rs.1/pixel of the area', () => {
  assert.equal(editPrice({ pixels: 2000 }), 2000);
});

test('resale split: 25% platform / 75% seller', () => {
  const s = resaleSplit(100000);
  assert.equal(s.platformFee, 25000);
  assert.equal(s.sellerShare, 75000);
  const s2 = resaleSplit(100001); // floor on fee, rest to seller
  assert.equal(s2.platformFee, 25000);
  assert.equal(s2.sellerShare, 75001);
});

test('overlap detection', () => {
  const a = { x: 0, y: 0, w: 100, h: 100 };
  assert.equal(rectsOverlap(a, { x: 50, y: 50, w: 10, h: 10 }), true); // inside
  assert.equal(rectsOverlap(a, { x: 99, y: 0, w: 10, h: 10 }), true); // touching edge (x+w=100 not > a.x+a.w? 99+10=109 > 100 -> overlap)
  assert.equal(rectsOverlap(a, { x: 100, y: 0, w: 10, h: 10 }), false); // adjacent, not overlapping
  assert.equal(rectsOverlap(a, { x: 0, y: 100, w: 10, h: 10 }), false); // adjacent below
  assert.equal(rectsOverlap(a, { x: 0, y: 0, w: 10, h: 10 }), true); // same space
});

test('validateRect: bounds, min size, max size', () => {
  assert.ok(validateRect({ x: 100, y: 100, w: 50, h: 40 }).errors.length === 0);
  assert.ok(validateRect({ x: -1, y: 0, w: 10, h: 10 }).errors.length > 0); // negative
  assert.ok(validateRect({ x: 0, y: 0, w: 5, h: 10 }).errors.length > 0); // below min
  assert.ok(validateRect({ x: 3150, y: 0, w: 100, h: 10 }).errors.length > 0); // out of bounds
  assert.ok(validateRect({ x: 0, y: 0, w: 300, h: 300 }).errors.length > 0); // over max area cap
  assert.equal(MIN_SELECT, 10);
});

test('validateRect returns price', () => {
  const v = validateRect({ x: 0, y: 0, w: 10, h: 10 });
  assert.equal(v.pixels, 100);
  assert.equal(v.price, 1000);
});