import express from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import {
  CANVAS_W, CANVAS_H, TOTAL_PIXELS, PIXEL_PRICE, MIN_SELECT, EDIT_FEE_PER_PIXEL,
  validateRect, rectPixels, editPrice, resaleSplit, fmtINR,
} from './rules.js';
import * as store from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const uploadsDir = join(__dirname, 'uploads');
mkdirSync(uploadsDir, { recursive: true });

const app = express();
const PORT = process.env.PORT || 3001;
const ADMIN_KEY = process.env.ADMIN_KEY || 'crorerupee-admin';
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
  return content;
}

app.get('/api/canvas-info', (_req, res) => {
  res.json({ width: CANVAS_W, height: CANVAS_H, totalPixels: TOTAL_PIXELS, pixelPrice: PIXEL_PRICE, minSelect: MIN_SELECT, editFeePerPixel: EDIT_FEE_PER_PIXEL });
});

app.get('/api/areas', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getPublicAreas());
});

app.get('/api/stats', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getStats());
});

app.get('/api/feed', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getFeed(limit));
});

app.get('/api/marketplace', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=5');
  res.json(store.getMarketplace());
});

app.get('/api/areas/:id', (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  const listing = store.getActiveListingByArea(area.id);
  res.json({ area: { ...area, image_url: area.image_path ? `/uploads/${area.image_path}` : null }, listing });
});

app.post('/api/purchase', limiter, upload.single('image'), (req, res) => {
  try {
    const body = req.body;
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
    if (store.areaOverlapsAny(rect.x, rect.y, rect.w, rect.h)) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(409).json({ error: 'That space is already owned. Pick an empty rectangle.' });
    }
    const kind = body.kind || (req.file ? 'image' : 'color');
    if (kind === 'image' && !req.file) {
      return res.status(400).json({ error: 'Please upload an image.' });
    }
    if (kind === 'emoji' && !body.emoji) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Pick an emoji.' });
    }
    if (kind === 'text' && (!body.textContent || body.textContent.length > 80)) {
      if (req.file) unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Text content must be 1-80 characters.' });
    }
    const content = parseContentBody(body);
    const area = store.createArea({
      ...rect,
      pixels: v.pixels,
      ownerName,
      contact,
      kind,
      ...content,
      imagePath: req.file ? req.file.filename : null,
    });
    res.status(201).json({ area, price: v.price, message: `Area purchased for ${fmtINR(v.price)}. It is now live on the canvas.` });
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
  const kind = req.body.kind || (req.file ? 'image' : area.kind);
  if (kind === 'image' && !req.file) return res.status(400).json({ error: 'Please upload an image.' });
  const content = parseContentBody(req.body);
  const cost = editPrice(area);
  const updated = store.updateAreaContent(area.id, { kind, ...content, imagePath: req.file ? req.file.filename : null });
  store.recordEdit(area.id, cost, ownerName);
  res.json({ area: updated, cost, message: `Content updated for ${fmtINR(cost)} (${area.pixels} pixels \u00d7 \u20B91).` });
});

app.post('/api/areas/:id/flag', limiter, (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  const reason = String(req.body.reason || '').trim();
  if (!reason || reason.length > 200) return res.status(400).json({ error: 'Please describe the issue (max 200 characters).' });
  store.addFlag(area.id, reason);
  res.json({ message: 'Flagged for review. Thank you.' });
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
  const listing = store.sellAreaViaListing(listingId, buyerName);
  if (!listing) return res.status(409).json({ error: 'This listing is no longer available.' });
  const split = resaleSplit(listing.price);
  res.status(201).json({ listing, split, message: `Area acquired for ${fmtINR(listing.price)}. Seller keeps ${fmtINR(split.sellerShare)}, platform fee ${fmtINR(split.platformFee)}.` });
});

app.get('/api/admin/flags', adminOnly, (_req, res) => {
  res.json(store.getFlags());
});

app.post('/api/admin/areas/:id/remove-content', adminOnly, (req, res) => {
  const area = store.getAreaById(Number(req.params.id));
  if (!area) return res.status(404).json({ error: 'Area not found.' });
  store.removeAreaContent(area.id);
  store.clearAreaFlags(area.id);
  res.json({ message: 'Content removed. Ownership record preserved.' });
});

app.get('/api/admin/health', (_req, res) => res.json({ ok: true }));

const clientDist = join(__dirname, '..', 'client', 'dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => res.sendFile(join(clientDist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  const message = err instanceof multer.MulterError ? 'Upload error: ' + err.message : (err.message || 'Server error.');
  res.status(400).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`Crore Rupee Homepage API on http://localhost:${PORT}`);
  console.log(`Admin key: ${ADMIN_KEY}`);
});