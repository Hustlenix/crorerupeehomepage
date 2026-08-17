import express from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { mkdirSync, existsSync, unlinkSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import {
  CANVAS_W, CANVAS_H, TOTAL_PIXELS, PIXEL_PRICE, ANIMATED_PIXEL_PRICE, MIN_SELECT, EDIT_FEE_PER_PIXEL,
  FOUNDER_BADGE_LIMIT, GENESIS_BLOCK, AUCTION_GUARD_FRACTION,
  validateRect, validateKind, pixelPrice, editPrice, resaleSplit, fmtINR, checkTextPolicy,
} from './rules.js';
import * as store from './db.js';
import { renderCanvasPng, renderBragPlate } from './png.js';
import { writeGifArea } from './gif.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const uploadsDir = join(__dirname, 'uploads');
const publicDir = join(__dirname, '..', 'public');
mkdirSync(uploadsDir, { recursive: true });

const app = express();
const PORT = process.env.PORT || 3001;
const ADMIN_KEY = process.env.ADMIN_KEY || 'crorerupee-admin';
const SITE_NAME = 'The Crore Rupee Homepage';
const SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;
app.use(express.json({ limit: '1mb' }));

app.use('/uploads', express.static(uploadsDir, { maxAge: '1h', immutable: true }));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down a little.' },
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = (file.originalname.match(/\.([a-z0-9]+)$/i) || [])[1] || 'png';
    cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.mimetype)) return cb(new Error('Only PNG, JPEG, GIF or WEBP images are allowed.'));
    cb(null, true);
  },
});

function adminOnly(req, res, next) {
  if (req.get('x-admin-key') !== ADMIN_KEY) return res.status(403).json({ error: 'Forbidden.' });
  next();
}

function parseContentBody(body) {
  const kind = body.kind;
  const content = {};
  if (kind === 'color') content.color = String(body.color || '#3b82f6').trim();
  if (kind === 'emoji') content.emoji = String(body.emoji || '').trim();
  if (kind === 'text') content.textContent = String(body.textContent || '').trim();
  if (body.link) content.link = String(body.link).trim();
  if (body.social) content.social = String(body.social).trim();
  if (body.groupTag) content.groupTag = String(body.groupTag).trim();
  return content;
}

function validateSocial(value) {
  if (!value) return { ok: true, social: null };
  const v = String(value).trim();
  if (/^@?[A-Za-z0-9_]{1,30}$/.test(v)) {
    return { ok: true, social: v.startsWith('@') ? v : '@' + v };
  }
  const m = /^https?:\/\/((www\.)?(x\.com|twitter\.com|linkedin\.com)\/[A-Za-z0-9_\/%.-]+)/i.exec(v);
  if (m) return { ok: true, social: m[0] };
  return { ok: false, error: 'Social profile must be an X/LinkedIn handle like @handle or a profile URL.' };
}

function validateGroupTag(value) {
  if (!value) return { ok: true, groupTag: null };
  const v = String(value).trim();
  if (v.length > 30) return { ok: false, error: 'Group/clan tag must be 30 characters or fewer.' };
  const err = checkTextPolicy(v);
  if (err) return { ok: false, error: err };
  return { ok: true, groupTag: v };
}

function checkPolicyFields(body, req) {
  const fields = [String(body.ownerName || ''), String(body.textContent || ''), String(body.emoji || '')];
  if (body.link) fields.push(String(body.link));
  for (const f of fields) {
    const err = checkTextPolicy(f);
    if (err) {
      if (req.file) {
        try { unlinkSync(req.file.path); } catch { /* ignore */ }
      }
      return err;
    }
  }
  return null;
}

function pageShell({ title, description, body, ogImage, noindex = false }) {
  const robots = noindex ? '<meta name="robots" content="noindex">' : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
${robots}
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
${ogImage ? `<meta property="og:image" content="${ogImage}">` : ''}
<meta property="og:type" content="website">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-V0YNPC40MM"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-V0YNPC40MM');</script>
</head>
<body>
${body}
</body>
</html>`;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ---------- API ----------

app.get('/api/canvas-info', (_req, res) => {
  res.json({ width: CANVAS_W, height: CANVAS_H, totalPixels: TOTAL_PIXELS, pixelPrice: PIXEL_PRICE, animatedPixelPrice: ANIMATED_PIXEL_PRICE, minSelect: MIN_SELECT, editFeePerPixel: EDIT_FEE_PER_PIXEL, founderLimit: FOUNDER_BADGE_LIMIT, genesis: GENESIS_BLOCK, auctionGuardFraction: AUCTION_GUARD_FRACTION });
});

app.get('/api/areas', (_req, res) => {
  store.expireStaleListings();
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getPublicAreas());
});

app.get('/api/stats', (_req, res) => {
  store.expireStaleListings();
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getStats());
});

app.get('/api/feed', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getFeed(limit));
});

app.get('/api/leaderboard', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 5, 20);
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getLeaderboard(limit));
});

app.get('/api/marketplace', (_req, res) => {
  store.expireStaleListings();
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getMarketplace());
});

app.get('/api/user/:name', (req, res) => {
  const name = String(req.params.name).trim();
  const summary = store.getUserSummary(name);
  if (summary.areaCount === 0) return res.status(404).json({ error: 'No pixel owner with that name.' });
  res.set('Cache-Control', 'public, max-age=5');
  res.json({ summary, areas: store.getUserAreas(name) });
});

app.get('/api/areas/:id', (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  if (area.flag_count >= 5) return res.status(404).json({ error: 'Area not found.' });
  const listing = store.getActiveListingByArea(area.id);
  res.json({ area: { ...area, image_url: area.image_path ? `/uploads/${area.image_path}` : null, founder: store.isFounderArea(area.id) }, listing });
});

app.post('/api/purchase', limiter, upload.single('image'), (req, res) => {
  try {
    const body = req.body ?? {};
    const rect = { x: Number(body.x), y: Number(body.y), w: Number(body.w), h: Number(body.h) };
    const v = validateRect(rect);
    if (v.errors.length) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: v.errors.join(' ') });
    }
    const ownerName = String(body.ownerName || '').trim();
    const contact = String(body.contact || '').trim();
    if (ownerName.length < 2 || ownerName.length > 40) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Display name must be between 2 and 40 characters.' });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) && !/^[0-9+\-\s]{8,15}$/.test(contact)) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'A valid email or phone number is required to claim ownership.' });
    }
    const policyErr = checkPolicyFields(body, req);
    if (policyErr) return res.status(400).json({ error: policyErr });
    if (store.areaOverlapsAny(rect.x, rect.y, rect.w, rect.h)) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(409).json({ error: 'That space is already owned. Pick an empty rectangle.' });
    }
    const kind = body.kind || (req.file ? 'image' : 'color');
    if (!validateKind(kind)) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Unknown content kind.' });
    }
    if (kind === 'image' && !req.file) {
      return res.status(400).json({ error: 'Please upload an image.' });
    }
    if (kind === 'gif' && (!req.file || !/\.gif$/i.test(req.file.originalname))) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Animated areas need an actual .gif file.' });
    }
    if (kind === 'emoji' && !body.emoji) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Pick an emoji.' });
    }
    if (kind === 'text' && (!body.textContent || body.textContent.length > 80)) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Text content must be 1-80 characters.' });
    }
    const socialCheck = validateSocial(body.social);
    if (!socialCheck.ok) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: socialCheck.error });
    }
    const groupCheck = validateGroupTag(body.groupTag);
    if (!groupCheck.ok) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: groupCheck.error });
    }
    // 99% auction guard — the final 1% is reserved for the live finale
    const stats = store.getStats();
    if (stats.pixelsSold + v.pixels > TOTAL_PIXELS * AUCTION_GUARD_FRACTION) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(409).json({ error: `The canvas is ${stats.percentSold}% sold and only ${(TOTAL_PIXELS * (1 - AUCTION_GUARD_FRACTION)).toLocaleString('en-IN')} pixels remain — the final 1% is reserved for the live auction. Follow along and grab a seat.` });
    }
    // process animated GIFs into frame PNGs before saving
    let gifMeta = null;
    if (kind === 'gif' && req.file) {
      const gifDir = `gif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const proc = writeGifArea(join(uploadsDir, gifDir), readFileSync(req.file.path));
      if (proc.error) {
        unlinkSync(req.file.path);
        return res.status(400).json({ error: proc.error });
      }
      gifMeta = JSON.stringify({ dir: gifDir, w: proc.w, h: proc.h, frames: proc.frameCount, stored: proc.stored, delays: null, frameMap: null });
    }
    const content = parseContentBody(body);
    const area = store.createArea({
      ...rect,
      pixels: v.pixels,
      ownerName,
      contact,
      kind,
      ...content,
      social: socialCheck.social,
      groupTag: groupCheck.groupTag,
      imagePath: req.file ? req.file.filename : null,
      gifMeta,
    });
    scheduleOgRegen();
    const founder = store.isFounderArea(area.id);
    const price = v.pixels * pixelPrice(kind);
    res.status(201).json({
      area: { ...area, founder },
      price,
      founder,
      message: `Area purchased for ${fmtINR(price)}. It is now live on the canvas.`,
    });
  } catch (err) {
    if (req.file) {
      try { unlinkSync(req.file.path); } catch { /* ignore */ }
    }
    throw err;
  }
});

app.post('/api/areas/:id/edit', limiter, upload.single('image'), (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  const ownerName = String(req.body.ownerName || '').trim();
  const contact = String(req.body.contact || '').trim();
  if (ownerName !== area.owner_name || contact !== area.contact) {
    if (req.file) unlinkSync(req.file.path);
    return res.status(403).json({ error: 'Ownership verification failed. The name and contact must match the original purchase.' });
  }
  const policyErr = checkPolicyFields(req.body, req);
  if (policyErr) return res.status(400).json({ error: policyErr });
  const kind = req.body.kind || (req.file ? 'image' : area.kind);
  if (!validateKind(kind)) return res.status(400).json({ error: 'Unknown content kind.' });
  if (kind === 'image' && !req.file) return res.status(400).json({ error: 'Please upload an image.' });
  if (kind === 'gif' && (!req.file || !/\.gif$/i.test(req.file.originalname))) {
    if (req.file) unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Animated areas need an actual .gif file.' });
  }
  const socialCheck = validateSocial(req.body.social);
  if (!socialCheck.ok) return res.status(400).json({ error: socialCheck.error });
  const groupCheck = validateGroupTag(req.body.groupTag);
  if (!groupCheck.ok) return res.status(400).json({ error: groupCheck.error });
  const content = parseContentBody(req.body);
  let gifMeta = null;
  if (kind === 'gif' && req.file) {
    const gifDir = `gif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const proc = writeGifArea(join(uploadsDir, gifDir), readFileSync(req.file.path));
    if (proc.error) {
      unlinkSync(req.file.path);
      return res.status(400).json({ error: proc.error });
    }
    gifMeta = JSON.stringify({ dir: gifDir, w: proc.w, h: proc.h, frames: proc.frameCount, stored: proc.stored });
  }
  const cost = editPrice(area);
  const updated = store.updateAreaContent(area.id, { kind, ...content, social: socialCheck.social, groupTag: groupCheck.groupTag, imagePath: req.file ? req.file.filename : null, gifMeta });
  store.recordEdit(area.id, cost, ownerName);
  scheduleOgRegen();
  res.json({ area: updated, cost, message: `Content updated for ${fmtINR(cost)} (${area.pixels} pixels \u00d7 \u20B91).` });
});

app.post('/api/areas/:id/flag', limiter, (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  const reason = String(req.body.reason || '').trim();
  if (!reason || reason.length > 200) return res.status(400).json({ error: 'Please describe the issue (max 200 characters).' });
  const result = store.addFlag(area.id, reason);
  res.json({ message: result.autoHidden ? 'This area was hidden from the canvas pending review. Thank you.' : 'Flagged for review. Thank you.' });
});

app.post('/api/areas/:id/list', limiter, (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  const ownerName = String(req.body.ownerName || '').trim();
  const contact = String(req.body.contact || '').trim();
  if (ownerName !== area.owner_name || contact !== area.contact) {
    return res.status(403).json({ error: 'Ownership verification failed. The name and contact must match the original purchase.' });
  }
  const price = Math.floor(Number(req.body.price));
  if (!Number.isInteger(price) || price < 100 || price > 100000000) {
    return res.status(400).json({ error: 'List price must be between \u20B9100 and \u20B910,00,00,000.' });
  }
  store.listArea(area.id, price, ownerName);
  res.status(201).json({ message: `Area listed for resale at ${fmtINR(price)}.` });
});

app.post('/api/marketplace/:listingId/buy', limiter, (req, res) => {
  const listingId = Number(req.params.listingId);
  const buyerName = String(req.body.buyerName || '').trim();
  const contact = String(req.body.contact || '').trim();
  if (buyerName.length < 2 || buyerName.length > 40) return res.status(400).json({ error: 'Display name must be between 2 and 40 characters.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) && !/^[0-9+\-\s]{8,15}$/.test(contact)) {
    return res.status(400).json({ error: 'A valid email or phone number is required.' });
  }
  const policyErr = checkPolicyFields({ ownerName: buyerName }, req);
  if (policyErr) return res.status(400).json({ error: policyErr });
  const listing = store.sellAreaViaListing(listingId, buyerName, contact);
  if (!listing) return res.status(409).json({ error: 'This listing is no longer available.' });
  const split = resaleSplit(listing.price);
  scheduleOgRegen();
  res.status(201).json({ listing, split, message: `Area acquired for ${fmtINR(listing.price)}. Seller keeps ${fmtINR(split.sellerShare)}, platform fee ${fmtINR(split.platformFee)}.` });
});

// ---------- Admin ----------

app.get('/api/admin/flags', adminOnly, (_req, res) => {
  res.json(store.getFlags());
});

app.post('/api/admin/areas/:id/remove-content', adminOnly, (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  store.removeAreaContent(area.id);
  store.clearAreaFlags(area.id);
  scheduleOgRegen();
  res.json({ message: 'Content removed. Ownership record preserved.' });
});

app.post('/api/admin/areas/:id/restore', adminOnly, (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  store.restoreAreaContent(area.id);
  store.clearAreaFlags(area.id);
  scheduleOgRegen();
  res.json({ message: 'Area restored to a neutral tile.' });
});

app.get('/api/admin/health', (_req, res) => res.json({ ok: true }));

// ---------- OG images ----------

let ogCache = null;
let ogHighlightCache = new Map();
let ogTimer = null;

function scheduleOgRegen() {
  clearTimeout(ogTimer);
  ogTimer = setTimeout(regenerateOg, 5000);
}

function regenerateOg() {
  try {
    const areas = store.getPublicAreas();
    ogCache = renderCanvasPng({ width: 640, height: 625, areas });
    ogHighlightCache = new Map();
    for (const a of areas) {
      // brag plate: spotlight the owner's area, dim the rest, pixel text "I JUST BOUGHT X PIXELS OF INDIAN INTERNET HISTORY"
      ogHighlightCache.set(
        a.id,
        renderBragPlate({
          width: 640,
          height: 625,
          areas,
          areaId: a.id,
          pixelsText: a.pixels.toLocaleString('en-IN'),
          subText: a.kind === 'gif' ? 'ANIMATED PIXELS OF INDIAN INTERNET HISTORY' : 'OF INDIAN INTERNET HISTORY',
        })
      );
    }
  } catch (err) {
    console.error('OG regen failed:', err);
  }
}

setInterval(() => {
  regenerateOg();
  store.expireStaleListings();
}, 5 * 60 * 1000);

app.get('/og.png', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.type('image/png');
  res.send(ogCache || Buffer.alloc(0));
});

app.get('/og/area/:id.png', (req, res) => {
  const id = Number(req.params.id);
  res.set('Cache-Control', 'public, max-age=300');
  res.type('image/png');
  res.send(ogHighlightCache.get(id) || Buffer.alloc(0));
});

// ---------- Server-rendered pages ----------

app.get('/area/:id', (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area || area.flag_count >= 5) {
    return res.status(404).send(pageShell({ title: 'Area not found | The Crore Rupee Homepage', description: 'This pixel area could not be found.', body: '<main class="mini-page"><h1>404</h1><p>These pixels are not available, sorry.</p><a class="btn btn-primary" href="/">Back to the homepage</a></main>' }));
  }
  const content = area.content_removed
    ? 'Content removed by moderators.'
    : area.kind === 'text'
      ? area.text_content
      : area.kind === 'emoji'
        ? area.emoji
        : area.kind === 'gif'
          ? 'Animated GIF area'
          : area.kind === 'image'
            ? 'Image area'
            : 'Colored area';
  const price = fmtINR(area.purchase_price);
  const founderBadge = store.isFounderArea(area.id) ? ' <span class="founder-badge">FOUNDER</span>' : '';
  const socialLine = area.social
    ? `<p>Verified profile: <a class="verify-link" href="${/^https?:/i.test(area.social) ? esc(area.social) : `https://x.com/${encodeURIComponent(area.social.replace(/^@/, ''))}`}" target="_blank" rel="noopener noreferrer">\u2705 ${esc(area.social)}</a></p>`
    : '';
  const groupLine = area.group_tag ? `<p>Clan: <span class="clan-tag">${esc(area.group_tag)}</span></p>` : '';
  const listing = store.getActiveListingByArea(area.id);
  const listingLine = listing
    ? `<p class="on-sale-note">\u{1F7E1} On sale in the marketplace for <strong>${fmtINR(listing.price)}</strong> by ${esc(listing.seller_name)}. <a href="/marketplace.html">Buy it now</a>.</p>`
    : '';
  const body = `<main class="mini-page">
  <h1>Area #${area.id}${founderBadge}</h1>
  <p class="area-quote">${esc(content)}</p>
  <p>Owned by <a href="/user/${encodeURIComponent(area.owner_name)}">${esc(area.owner_name)}</a> &middot; ${area.w}\u00d7${area.h} pixels at (${area.x}, ${area.y})${area.kind === 'gif' ? ' &middot; \u{1F3AC} animated' : ''}</p>
  <p>Originally purchased for <strong>${price}</strong> on ${new Date(area.created_at).toLocaleDateString('en-IN')}.</p>
  ${socialLine}
  ${groupLine}
  ${listingLine}
  ${area.link ? `<p><a class="btn btn-primary" href="${esc(area.link)}" target="_blank" rel="noopener noreferrer">Visit their site</a></p>` : ''}
  <p><a class="btn" href="/">See it on the canvas</a></p>
</main>`;
  res.send(
    pageShell({
      title: `Area #${area.id} — ${esc(area.owner_name)} | The Crore Rupee Homepage`,
      description: `${esc(area.owner_name)} owns ${area.w}\u00d7${area.h} pixels (${area.x}, ${area.y}) on the Crore Rupee Homepage. 1 crore pixels, \u20B910 each.`,
      ogImage: `${SITE_URL}/og/area/${area.id}.png`,
      body,
    })
  );
});

app.get('/user/:name', (req, res) => {
  const name = String(req.params.name).trim();
  const summary = store.getUserSummary(name);
  if (summary.areaCount === 0) {
    return res.status(404).send(pageShell({ title: 'Not found | The Crore Rupee Homepage', description: 'No pixel owner with that name.', body: '<main class="mini-page"><h1>404</h1><p>No pixel owner with that name.</p><a class="btn btn-primary" href="/">Back to the homepage</a></main>' }));
  }
  const body = `<main class="mini-page">
  <h1>${esc(summary.name)}${summary.founder ? ' <span class="founder-badge">FOUNDER</span>' : ''}</h1>
  <p>Owns <strong>${summary.areaCount}</strong> area${summary.areaCount === 1 ? '' : 's'} &middot; ${summary.pixels.toLocaleString('en-IN')} pixels &middot; ${fmtINR(summary.spentOnAreas)} spent</p>
  <div id="user-areas" class="user-areas">Loading areas...</div>
  <p><a class="btn" href="/">Back to the canvas</a></p>
</main>
<script>
fetch('/api/user/${encodeURIComponent(name)}').then(r => r.json()).then(d => {
  const el = document.getElementById('user-areas');
  el.innerHTML = d.areas.map(a => \`<a class="area-card" href="/area/\${a.id}">
    <span class="swatch" style="background:\${a.kind === 'color' ? a.color : '#d6d6e4'}">\${a.kind === 'emoji' ? a.emoji : ''}</span>
    <span>#\${a.id} &middot; \${a.w}\u00d7\${a.h} px\${a.listing_price ? ' &middot; ON SALE \u20B9' + a.listing_price.toLocaleString('en-IN') : ''}</span>
  </a>\`).join('') || '<p>No areas.</p>';
}).catch(() => { document.getElementById('user-areas').textContent = 'Failed to load.'; });
</script>`;
  res.send(
    pageShell({
      title: `${esc(name)} | Pixel owner on The Crore Rupee Homepage`,
      description: `${esc(name)} owns ${summary.areaCount} area(s) on the Crore Rupee Homepage.`,
      body,
      noindex: true,
    })
  );
});

app.use(express.static(publicDir, { maxAge: 300 }));

app.use((err, _req, res, _next) => {
  console.error(err);
  const message = err instanceof multer.MulterError ? 'Upload error: ' + err.message : (err.message || 'Server error.');
  res.status(400).json({ error: message });
});

// ---------- Boot ----------
// Only boot when run directly (node server/index.js) — not when imported by the test runner.

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  store.expireStaleListings();
  regenerateOg();

  app.listen(PORT, () => {
    console.log(`Crore Rupee Homepage on http://localhost:${PORT}`);
    console.log(`Admin key: ${ADMIN_KEY}`);
  });
}