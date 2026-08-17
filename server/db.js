import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resaleSplit, LISTING_TTL_DAYS, FLAG_AUTO_HIDE_THRESHOLD, FOUNDER_BADGE_LIMIT, pixelPrice } from './rules.js';

const HIDE_LIMIT = FLAG_AUTO_HIDE_THRESHOLD;

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(join(dataDir, 'crorerupee.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  w INTEGER NOT NULL,
  h INTEGER NOT NULL,
  pixels INTEGER NOT NULL,
  owner_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'color',
  color TEXT,
  emoji TEXT,
  text_content TEXT,
  link TEXT,
  image_path TEXT,
  gif_meta TEXT,
  social TEXT,
  group_tag TEXT,
  is_house INTEGER NOT NULL DEFAULT 0,
  purchase_price INTEGER NOT NULL,
  edit_count INTEGER NOT NULL DEFAULT 0,
  flag_count INTEGER NOT NULL DEFAULT 0,
  content_removed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  area_id INTEGER NOT NULL REFERENCES areas(id),
  type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  platform_fee INTEGER NOT NULL DEFAULT 0,
  seller_share INTEGER NOT NULL DEFAULT 0,
  actor_name TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  area_id INTEGER NOT NULL UNIQUE REFERENCES areas(id),
  price INTEGER NOT NULL,
  seller_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  sold_at TEXT
);

CREATE TABLE IF NOT EXISTS flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  area_id INTEGER NOT NULL REFERENCES areas(id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

export function nowIso() {
  return new Date().toISOString();
}

export function getAreaById(id) {
  return db.prepare('SELECT * FROM areas WHERE id = ?').get(id);
}

export function expireStaleListings() {
  const cutoff = new Date(Date.now() - LISTING_TTL_DAYS * 24 * 3600 * 1000).toISOString();
  const r = db.prepare("UPDATE listings SET status = 'expired' WHERE status = 'active' AND created_at < ?").run(cutoff);
  return Number(r.changes);
}

export function getPublicAreas() {
  return db
    .prepare(
      `SELECT id, x, y, w, h, pixels, kind, color, emoji, text_content, link, image_path, gif_meta, social, group_tag, owner_name, is_house, content_removed, created_at
       FROM areas WHERE flag_count < ? ORDER BY id ASC`
    )
    .all(HIDE_LIMIT)
    .map((a) => ({ ...a, image_url: a.image_path ? `/uploads/${a.image_path}` : null }));
}

export function getAreaPublic(areaId) {
  const a = db.prepare(`SELECT * FROM areas WHERE id = ? AND flag_count < ?`).get(areaId, HIDE_LIMIT);
  if (!a) return null;
  return { ...a, image_url: a.image_path ? `/uploads/${a.image_path}` : null };
}

export function getActiveListingByArea(areaId) {
  return db.prepare("SELECT * FROM listings WHERE area_id = ? AND status = 'active' AND created_at >= ?").get(areaId, new Date(Date.now() - LISTING_TTL_DAYS * 24 * 3600 * 1000).toISOString());
}

export function isFounderArea(areaId) {
  const a = db.prepare('SELECT is_house FROM areas WHERE id = ?').get(areaId);
  if (!a) return false;
  return !a.is_house && Number(areaId) <= FOUNDER_BADGE_LIMIT;
}

export function getStats() {
  const areas = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(pixels), 0) AS px, COALESCE(SUM(purchase_price), 0) AS initial FROM areas').get();
  const house = db.prepare('SELECT COALESCE(SUM(purchase_price), 0) AS initial FROM areas WHERE is_house = 1').get();
  const fees = db.prepare("SELECT COALESCE(SUM(amount), 0) AS edit_earned FROM transactions WHERE type = 'edit'").get();
  const resale = db.prepare("SELECT COALESCE(SUM(platform_fee), 0) AS fee FROM transactions WHERE type = 'resale'").get();
  const listings = db.prepare("SELECT COUNT(*) AS n FROM listings WHERE status = 'active' AND created_at >= ?").get(new Date(Date.now() - LISTING_TTL_DAYS * 24 * 3600 * 1000).toISOString());
  const flags = db.prepare('SELECT COUNT(*) AS n FROM flags').get();
  const edits = db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'edit'").get();
  const resales = db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'resale'").get();
  return {
    totalPixels: 10000000,
    pixelsSold: areas.px,
    pixelsRemaining: 10000000 - areas.px,
    percentSold: Number(((areas.px / 10000000) * 100).toFixed(4)),
    areaCount: areas.n,
    initialRevenue: areas.initial - house.initial,
    editRevenue: fees.edit_earned,
    resaleFeeRevenue: resale.fee,
    totalRevenue: areas.initial - house.initial + fees.edit_earned + resale.fee,
    activeListings: listings.n,
    flagCount: flags.n,
    editCount: edits.n,
    resaleCount: resales.n,
    founderLimit: FOUNDER_BADGE_LIMIT,
  };
}

export function getLeaderboard(limit = 5) {
  return db
    .prepare(
      `SELECT o.owner_name, o.pixels, o.areas, COALESCE(t.spend, 0) AS spend
       FROM (
         SELECT owner_name, SUM(pixels) AS pixels, COUNT(*) AS areas, MIN(id) AS first
         FROM areas WHERE is_house = 0 GROUP BY owner_name
       ) o
       LEFT JOIN (
         SELECT actor_name, SUM(amount) AS spend FROM transactions WHERE type IN ('purchase', 'resale') GROUP BY actor_name
       ) t ON t.actor_name = o.owner_name
       ORDER BY o.pixels DESC, COALESCE(t.spend, 0) DESC, o.first ASC LIMIT ?`
    )
    .all(limit)
    .map((r) => ({ ...r, founder: isFounderRank(r.owner_name) }));
}

// founder = the owner's first non-house area is among the first 100 buyer areas
function isFounderRank(ownerName) {
  const first = db.prepare('SELECT MIN(id) AS first FROM areas WHERE is_house = 0 AND owner_name = ?').get(ownerName);
  if (first.first === null) return false;
  const rank = db.prepare('SELECT COUNT(*) AS n FROM areas WHERE is_house = 0 AND id < ?').get(first.first);
  return rank.n + 1 <= FOUNDER_BADGE_LIMIT;
}

export function getUserSummary(ownerName) {
  const areas = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(pixels), 0) AS px, COALESCE(SUM(purchase_price), 0) AS spent FROM areas WHERE owner_name = ? AND is_house = 0').get(ownerName);
  const purchases = db.prepare("SELECT COALESCE(SUM(amount), 0) AS paid FROM transactions WHERE type IN ('purchase','resale') AND actor_name = ?").get(ownerName);
  return {
    name: ownerName,
    areaCount: areas.n,
    pixels: areas.px,
    spentOnAreas: areas.spent,
    totalPaid: purchases.paid,
    founder: isFounderRank(ownerName),
  };
}

export function getUserAreas(ownerName) {
  return db
    .prepare(
      `SELECT a.id, a.x, a.y, a.w, a.h, a.kind, a.color, a.emoji, a.text_content, a.link, a.image_path, a.gif_meta, a.social, a.group_tag, a.owner_name, a.content_removed, a.created_at, a.purchase_price,
              l.id AS listing_id, l.price AS listing_price
       FROM areas a LEFT JOIN listings l ON l.area_id = a.id AND l.status = 'active' AND l.created_at >= ?
       WHERE a.owner_name = ? ORDER BY a.id ASC`
    )
    .all(new Date(Date.now() - LISTING_TTL_DAYS * 24 * 3600 * 1000).toISOString(), ownerName)
    .map((r) => ({ ...r, image_url: r.image_path ? `/uploads/${r.image_path}` : null }));
}

export function getFeed(limit = 50) {
  const txns = db
    .prepare(
      `SELECT t.id, t.type, t.amount, t.actor_name, t.created_at, a.x, a.y, a.w, a.h, a.kind, a.owner_name AS area_owner
       FROM transactions t JOIN areas a ON a.id = t.area_id
       WHERE a.flag_count < ? AND a.is_house = 0
       ORDER BY t.id DESC LIMIT ?`
    )
    .all(HIDE_LIMIT, limit);
  const listings = db
    .prepare(
      `SELECT l.id, 'listed' AS type, l.price AS amount, l.seller_name AS actor_name, l.created_at, a.x, a.y, a.w, a.h, a.kind, a.owner_name AS area_owner
       FROM listings l JOIN areas a ON a.id = l.area_id
       WHERE l.status = 'active' AND l.created_at >= ? AND a.flag_count < ? AND a.is_house = 0
       ORDER BY l.id DESC LIMIT ?`
    )
    .all(new Date(Date.now() - LISTING_TTL_DAYS * 24 * 3600 * 1000).toISOString(), HIDE_LIMIT, limit);
  return [...txns, ...listings]
    .sort((a, b) => b.id - a.id)
    .slice(0, limit)
    .map((e) => ({ ...e, created_at: new Date(e.created_at).toISOString() }));
}

export function getMarketplace() {
  return db
    .prepare(
      `SELECT l.id AS listing_id, l.price, l.seller_name, l.created_at, a.id AS area_id, a.x, a.y, a.w, a.h, a.kind, a.color, a.emoji, a.text_content, a.link, a.image_path, a.owner_name
       FROM listings l JOIN areas a ON a.id = l.area_id
       WHERE l.status = 'active' AND l.created_at >= ? AND a.flag_count < ?
       ORDER BY l.created_at DESC`
    )
    .all(new Date(Date.now() - LISTING_TTL_DAYS * 24 * 3600 * 1000).toISOString(), HIDE_LIMIT)
    .map((r) => ({ ...r, image_url: r.image_path ? `/uploads/${r.image_path}` : null }));
}

export function getFlags() {
  return db
    .prepare(
      `SELECT f.id AS flag_id, f.reason, f.created_at, a.id AS area_id, a.x, a.y, a.w, a.h, a.owner_name, a.content_removed, a.kind, a.link, a.image_path, a.flag_count
       FROM flags f JOIN areas a ON a.id = f.area_id
       ORDER BY f.id DESC`
    )
    .all();
}

export function createArea({ x, y, w, h, pixels, ownerName, contact, kind, color, emoji, textContent, link, imagePath, gifMeta = null, social = null, groupTag = null, isHouse = false }) {
  const price = pixels * pixelPrice(kind);
  const info = db
    .prepare(
      `INSERT INTO areas (x, y, w, h, pixels, owner_name, contact, kind, color, emoji, text_content, link, image_path, gif_meta, social, group_tag, is_house, purchase_price, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(x, y, w, h, pixels, ownerName, contact, kind, color ?? null, emoji ?? null, textContent ?? null, link ?? null, imagePath ?? null, gifMeta ?? null, social ?? null, groupTag ?? null, isHouse ? 1 : 0, price, nowIso());
  const id = Number(info.lastInsertRowid);
  if (!isHouse) {
    db.prepare("INSERT INTO transactions (area_id, type, amount, platform_fee, seller_share, actor_name, created_at) VALUES (?, 'purchase', ?, 0, 0, ?, ?)").run(id, price, ownerName, nowIso());
  }
  return getAreaById(id);
}

export function updateAreaContent(areaId, fields) {
  db.prepare(
    `UPDATE areas SET kind = ?, color = ?, emoji = ?, text_content = ?, link = ?, image_path = ?, gif_meta = ?, social = ?, group_tag = ?, edit_count = edit_count + 1, created_at = created_at WHERE id = ?`
  ).run(
    fields.kind,
    fields.color ?? null,
    fields.emoji ?? null,
    fields.textContent ?? null,
    fields.link ?? null,
    fields.imagePath ?? null,
    fields.gifMeta ?? null,
    fields.social ?? null,
    fields.groupTag ?? null,
    areaId
  );
  return getAreaById(areaId);
}

export function recordEdit(areaId, amount, actorName) {
  db.prepare("INSERT INTO transactions (area_id, type, amount, platform_fee, seller_share, actor_name, created_at) VALUES (?, 'edit', ?, 0, 0, ?, ?)").run(areaId, amount, actorName, nowIso());
}

export function addFlag(areaId, reason) {
  db.prepare('UPDATE areas SET flag_count = flag_count + 1 WHERE id = ?').run(areaId);
  db.prepare('INSERT INTO flags (area_id, reason, created_at) VALUES (?, ?, ?)').run(areaId, reason, nowIso());
  const area = getAreaById(areaId);
  if (area.flag_count >= FLAG_AUTO_HIDE_THRESHOLD) {
    removeAreaContent(areaId);
    return { autoHidden: true };
  }
  return { autoHidden: false };
}

export function restoreAreaContent(areaId) {
  db.prepare(
    "UPDATE areas SET content_removed = 0, kind = 'color', color = '#94a3b8', emoji = NULL, text_content = NULL, link = NULL, image_path = NULL WHERE id = ?"
  ).run(areaId);
}

export function listArea(areaId, price, sellerName) {
  db.prepare("UPDATE listings SET status = 'cancelled' WHERE area_id = ? AND status = 'active'").run(areaId);
  db.prepare('INSERT INTO listings (area_id, price, seller_name, created_at) VALUES (?, ?, ?, ?)').run(areaId, price, sellerName, nowIso());
}

export function cancelListing(listingId) {
  db.prepare("UPDATE listings SET status = 'cancelled' WHERE id = ? AND status = 'active'").run(listingId);
}

export function sellAreaViaListing(listingId, buyerName, buyerContact = null) {
  const listing = db.prepare("SELECT * FROM listings WHERE id = ? AND status = 'active'").get(listingId);
  if (!listing) return null;
  const { platformFee, sellerShare } = resaleSplit(listing.price);
  db.prepare("UPDATE listings SET status = 'sold', sold_at = ? WHERE id = ?").run(nowIso(), listingId);
  db.prepare('UPDATE areas SET owner_name = ?, contact = ?, social = NULL, group_tag = NULL, purchase_price = ? WHERE id = ?').run(buyerName, buyerContact || 'resale-buyer', listing.price, listing.area_id);
  db.prepare("INSERT INTO transactions (area_id, type, amount, platform_fee, seller_share, actor_name, created_at) VALUES (?, 'resale', ?, ?, ?, ?, ?)").run(
    listing.area_id,
    listing.price,
    platformFee,
    sellerShare,
    buyerName,
    nowIso()
  );
  return listing;
}

export function removeAreaContent(areaId) {
  db.prepare(
    "UPDATE areas SET content_removed = 1, kind = 'color', color = '#20242e', emoji = NULL, text_content = NULL, link = NULL, image_path = NULL WHERE id = ?"
  ).run(areaId);
}

export function clearAreaFlags(areaId) {
  db.prepare('DELETE FROM flags WHERE area_id = ?').run(areaId);
  db.prepare('UPDATE areas SET flag_count = 0 WHERE id = ?').run(areaId);
}

export function areaOverlapsAny(x, y, w, h) {
  const rows = db.prepare('SELECT x, y, w, h FROM areas').all();
  return rows.some((a) => !(x + w <= a.x || a.x + a.w <= x || y + h <= a.y || a.y + a.h <= y));
}