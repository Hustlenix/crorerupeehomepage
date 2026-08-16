import { db } from './db.js';
import { rectPixels, rectPrice } from './rules.js';

function seedArea({ x, y, w, h, ownerName, contact, kind, color, emoji, textContent, link }) {
  const pixels = rectPixels(x, y, w, h);
  const price = rectPrice(x, y, w, h);
  const created = new Date(Date.now() - Math.floor(Math.random() * 30) * 24 * 3600 * 1000).toISOString();
  const info = db
    .prepare(
      `INSERT INTO areas (x, y, w, h, pixels, owner_name, contact, kind, color, emoji, text_content, link, purchase_price, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(x, y, w, h, pixels, ownerName, contact, kind, color ?? null, emoji ?? null, textContent ?? null, link ?? null, price, created);
  const id = Number(info.lastInsertRowid);
  db.prepare("INSERT INTO transactions (area_id, type, amount, platform_fee, seller_share, actor_name, created_at) VALUES (?, 'purchase', ?, 0, 0, ?, ?)").run(id, price, ownerName, created);
  return id;
}

const count = db.prepare('SELECT COUNT(*) AS n FROM areas').get().n;
if (count > 0) {
  console.log(`Database already has ${count} areas. Skipping seed.`);
  process.exit(0);
}

seedArea({ x: 40, y: 40, w: 300, h: 180, ownerName: 'Samosa Bay', contact: 'samosa@demo.in', kind: 'image', link: 'https://en.wikipedia.org/wiki/Samosa', image_path: null, emoji: null, textContent: null });
seedArea({ x: 380, y: 60, w: 200, h: 120, ownerName: 'Chai Point', contact: 'chai@demo.in', kind: 'text', textContent: 'Best Chai in Town \u2615', color: null, emoji: null, link: null });
seedArea({ x: 620, y: 100, w: 150, h: 150, ownerName: 'Mumbai Mornings', contact: 'mumbai@demo.in', kind: 'color', color: '#f59e0b', textContent: null, emoji: null, link: null });
seedArea({ x: 40, y: 260, w: 220, h: 140, ownerName: 'Gully Cricket Club', contact: 'gully@demo.in', kind: 'text', textContent: 'Gully Cricket Champions \U0001F3CF', color: null, emoji: null, link: null });
seedArea({ x: 300, y: 240, w: 180, h: 180, ownerName: 'AutoRide', contact: 'auto@demo.in', kind: 'emoji', emoji: '\U0001F695', color: null, textContent: null, link: null });
seedArea({ x: 520, y: 280, w: 260, h: 160, ownerName: 'Biryani Palace', contact: 'biryani@demo.in', kind: 'image', link: 'https://en.wikipedia.org/wiki/Biryani', image_path: null, emoji: null, textContent: null });
seedArea({ x: 40, y: 440, w: 200, h: 200, ownerName: 'Cricket Live', contact: 'cricket@demo.in', kind: 'emoji', emoji: '\U0001F3CF', color: null, textContent: null, link: null });
seedArea({ x: 280, y: 460, w: 220, h: 120, ownerName: 'Street Food Diaries', contact: 'food@demo.in', kind: 'text', textContent: 'Street Food Diaries \U0001F354', color: null, emoji: null, link: null });
seedArea({ x: 540, y: 480, w: 200, h: 150, ownerName: 'Monsoon Magic', contact: 'monsoon@demo.in', kind: 'color', color: '#6366f1', textContent: null, emoji: null, link: null });
seedArea({ x: 800, y: 60, w: 120, h: 120, ownerName: 'India Flag Fans', contact: 'flag@demo.in', kind: 'emoji', emoji: '\U0001F1EE\U0001F1F3', color: null, textContent: null, link: null });
seedArea({ x: 960, y: 200, w: 240, h: 160, ownerName: 'Kabaddi League', contact: 'kabaddi@demo.in', kind: 'text', textContent: 'KABADDI KABADDI KABADDI', color: null, emoji: null, link: null });
seedArea({ x: 800, y: 300, w: 130, h: 130, ownerName: 'Taj Timelapse', contact: 'taj@demo.in', kind: 'color', color: '#ec4899', textContent: null, emoji: null, link: null });
seedArea({ x: 60, y: 680, w: 250, h: 180, ownerName: 'Yoga at Dawn', contact: 'yoga@demo.in', kind: 'text', textContent: 'Yoga at 5 AM \U0001FAF6', color: null, emoji: null, link: null });
seedArea({ x: 350, y: 620, w: 220, h: 130, ownerName: 'Railway Food', contact: 'rail@demo.in', kind: 'emoji', emoji: '\U0001F682', color: null, textContent: null, link: null });
seedArea({ x: 620, y: 660, w: 300, h: 200, ownerName: 'Bollywood Rewind', contact: 'bw@demo.in', kind: 'color', color: '#8b5cf6', textContent: null, emoji: null, link: null });
seedArea({ x: 980, y: 400, w: 260, h: 140, ownerName: 'Chennai Express Fans', contact: 'ce@demo.in', kind: 'text', textContent: 'Chennai Express Forever \U0001F684', color: null, emoji: null, link: null });
seedArea({ x: 80, y: 900, w: 200, h: 200, ownerName: 'Kumbh Mela 2025', contact: 'kumbh@demo.in', kind: 'emoji', emoji: '\U0001F9E9', color: null, textContent: null, link: null });
seedArea({ x: 320, y: 800, w: 240, h: 150, ownerName: 'Chai Stall No. 7', contact: 'stall7@demo.in', kind: 'color', color: '#f97316', textContent: null, emoji: null, link: null });
seedArea({ x: 600, y: 900, w: 200, h: 160, ownerName: 'Saree Symphony', contact: 'saree@demo.in', kind: 'text', textContent: 'Saree Symphony \U0001F9E1', color: null, emoji: null, link: null });
seedArea({ x: 850, y: 580, w: 300, h: 200, ownerName: 'Desi Memes Inc', contact: 'memes@demo.in', kind: 'image', link: 'https://knowyourmeme.com', image_path: null, emoji: null, textContent: null });
seedArea({ x: 40, y: 1140, w: 260, h: 160, ownerName: 'North Block', contact: 'north@demo.in', kind: 'color', color: '#10b981', textContent: null, emoji: null, link: null });
seedArea({ x: 340, y: 1000, w: 220, h: 200, ownerName: 'Rickshaw Riders', contact: 'rickshaw@demo.in', kind: 'emoji', emoji: '\U0001F6FA', color: null, textContent: null, link: null });
seedArea({ x: 600, y: 1100, w: 280, h: 150, ownerName: 'Jalebi Junction', contact: 'jalebi@demo.in', kind: 'text', textContent: 'Jalebi Junction \U0001F9C1', color: null, emoji: null, link: null });
seedArea({ x: 920, y: 820, w: 240, h: 180, ownerName: 'Himalayan Treks', contact: 'trek@demo.in', kind: 'color', color: '#0ea5e9', textContent: null, emoji: null, link: null });
seedArea({ x: 1200, y: 60, w: 300, h: 180, ownerName: 'Digital India 2.0', contact: 'digi@demo.in', kind: 'text', textContent: 'Digital India 2.0 \U0001F4F1', color: null, emoji: null, link: null });
seedArea({ x: 1200, y: 280, w: 200, h: 200, ownerName: 'Spice Route', contact: 'spice@demo.in', kind: 'emoji', emoji: '\U0001F33F', color: null, textContent: null, link: null });
seedArea({ x: 1440, y: 100, w: 260, h: 160, ownerName: 'Cricket Fever', contact: 'fever@demo.in', kind: 'color', color: '#ef4444', textContent: null, emoji: null, link: null });
seedArea({ x: 1440, y: 300, w: 200, h: 150, ownerName: 'Mango Season', contact: 'mango@demo.in', kind: 'text', textContent: 'Mango Season \U0001F96D', color: null, emoji: null, link: null });
seedArea({ x: 1700, y: 80, w: 280, h: 180, ownerName: 'Startup India', contact: 'startup@demo.in', kind: 'image', link: 'https://www.startupindia.gov.in', image_path: null, emoji: null, textContent: null });
seedArea({ x: 1700, y: 300, w: 220, h: 160, ownerName: 'Kite Flying Day', contact: 'kite@demo.in', kind: 'emoji', emoji: '\U0001F3EF', color: null, textContent: null, link: null });

const px = db.prepare('SELECT COALESCE(SUM(pixels),0) AS px, COUNT(*) AS n FROM areas').get();
console.log(`Seeded ${px.n} demo areas covering ${px.px.toLocaleString('en-IN')} pixels (\u20B9${(px.px * 10).toLocaleString('en-IN')}).`);