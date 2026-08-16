import { db } from './db.js';
import { GENESIS_BLOCK, PIXEL_PRICE } from './rules.js';

function seedArea({ x, y, w, h, ownerName, contact, kind, color, textContent, link, createdDaysAgo = 0 }) {
  const pixels = w * h;
  const price = pixels * PIXEL_PRICE;
  const created = new Date(Date.now() - createdDaysAgo * 24 * 3600 * 1000).toISOString();
  const info = db
    .prepare(
      `INSERT INTO areas (x, y, w, h, pixels, owner_name, contact, kind, color, emoji, text_content, link, purchase_price, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`
    )
    .run(x, y, w, h, pixels, ownerName, contact, kind, color ?? null, textContent ?? null, link ?? null, price, created);
  const id = Number(info.lastInsertRowid);
  db.prepare("INSERT INTO transactions (area_id, type, amount, platform_fee, seller_share, actor_name, created_at) VALUES (?, 'purchase', ?, 0, 0, ?, ?)").run(id, price, ownerName, created);
  return id;
}

const count = db.prepare('SELECT COUNT(*) AS n FROM areas').get().n;
if (count > 0) {
  console.log(`Database already has ${count} areas. Skipping seed.`);
  process.exit(0);
}

seedArea({
  ...GENESIS_BLOCK,
  ownerName: 'The Genesis Block',
  contact: 'genesis@crorerupeehomepage.com',
  kind: 'text',
  color: '#1e293b',
  textContent: 'THE GENESIS BLOCK — the first 10,000 pixels of Indian internet history',
  link: null,
});

const px = db.prepare('SELECT COALESCE(SUM(pixels),0) AS px, COUNT(*) AS n FROM areas').get();
console.log(`Seeded genesis block (${px.n} area, ${px.px.toLocaleString('en-IN')} pixels). The canvas is empty and waiting.`);