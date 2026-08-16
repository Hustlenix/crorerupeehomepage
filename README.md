# The Crore Rupee Homepage

A permanent public canvas — 1 crore pixels (3200 × 3125), ₹10 each. Anyone can buy a rectangle, display an image, emoji, text or color, and resell it later. A modern Indian take on the 2005 Million Dollar Homepage, with a live activity feed, a resale marketplace, a wall of fame, and a public ownership record.

## Rules

- **Fixed supply**: exactly 10,000,000 pixels. No more will ever exist.
- **Area ownership**: people buy rectangles (min 10×10), not scattered pixels.
- **Initial price**: ₹10 per pixel (full canvas = ₹10 crore). Flat — no auctions, no premium spots.
- **Genesis block**: the top-left 100×100 is reserved as the site's founding block.
- **Edit fee**: ₹1 per pixel edited (content updates after payment).
- **Resale**: owners may list an area at any price (75% to seller, 25% platform). Listings auto-expire after 45 days.
- **Founder badge**: the first 100 areas get a permanent ★ FOUNDER badge.
- **Public record**: ownership and transfers are permanent and visible to everyone.
- **Moderation**: instant publish; anyone can flag, 5+ flags auto-hides, admin reviews. Content policy bans profanity, political ads, gambling and loan pitches. Ownership is never removed — only content.
- **Permanence**: nobody can ever paint over your area.

## Stack

- **Backend**: Node.js (Express 5) + built-in SQLite (`node:sqlite`, no native deps) + Multer uploads
- **Frontend**: vanilla HTML/CSS/JS (no frameworks) — single `<canvas>` renderer with pan/zoom/pinch, drag-to-select, hover tooltips
- **Images**: server-rendered OG PNGs (`/og.png`, `/og/area/:id.png`) regenerated on a debounce + 5-min interval — pure zlib, no native deps
- **SEO**: server-rendered `/area/:id` and `/user/:name` pages with Open Graph tags
- **Analytics**: GA4 (`G-V0YNPC40MM`)
- **Rate limiting**: `express-rate-limit` on purchase/edit/flag/buy endpoints

## Run it

```bash
npm install
npm run reset   # wipe the database (canvas starts empty)
npm run seed    # create the genesis block
npm start       # http://localhost:3001
```

That's it — no build step, no client install. The frontend in `public/` is served directly.

## Tests

```bash
npm test        # node --test server/
```

## Pages

- `/` — the canvas: ticker, sold/available counters, wall of fame, live feed, buy flow with crop tool, confetti + cha-ching, WhatsApp/X/copy share buttons
- `/marketplace.html` — resale listings
- `/pixel-list.html` — public ledger of every area
- `/faq.html`, `/press.html`, `/terms.html`, `/testimonials.html`
- `/area/:id` — permanent SEO page per area (OG image with highlight)
- `/user/:name` — public owner profile
- `/admin.html` — flag review console

## Admin

Admin endpoints (`/api/admin/*`) require the header `x-admin-key`. Default key: `crorerupee-admin` — set `ADMIN_KEY` env var in production.

## Roadmap (production phase)

- Real payments (UPI first, cards after) replacing the demo checkout
- Email receipts on purchase; "your pixels sold!" notifications
- Owner dashboard ("My Areas") with edit + list controls
- History/time-lapse page after 10% sold
- Server-side tile pre-rendering + CDN if the canvas fills up
- Railway/Render deploy + S3/R2 SQLite backups