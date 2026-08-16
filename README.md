# The Crore Rupee Homepage

A permanent public canvas — 1 crore pixels (3200 × 3125), ₹10 each. Anyone can buy a rectangle, display an image, emoji, text or color, and resell it later. A modern Indian take on the 2005 Million Dollar Homepage, with a live activity feed, a resale marketplace, and a public ownership record.

## Rules

- **Fixed supply**: exactly 10,000,000 pixels. No more will ever exist.
- **Area ownership**: people buy rectangles (min 10×10), not scattered pixels.
- **Initial price**: ₹10 per pixel (full canvas = ₹10 crore).
- **Edit fee**: ₹1 per pixel edited (content updates after payment).
- **Resale**: owners may list an area at any price. Seller keeps 75%, platform takes 25%.
- **Public record**: ownership and transfers are permanent and visible to everyone.
- **Moderation**: instant publish; visitors can flag content, admin can remove it (ownership record preserved).

## Stack

- **Backend**: Node.js (Express 5) + built-in SQLite (`node:sqlite`, no native deps) + Multer uploads
- **Frontend**: React 19 + Vite, canvas-based renderer with pan/zoom and drag-to-select
- **Rate limiting**: `express-rate-limit` on purchase/edit/flag/buy endpoints

## Run it

```bash
npm install
cd client && npm install && cd ..
npm run seed    # optional: demo areas so the canvas isn't empty
npm start       # http://localhost:3001 (serves built client)
```

Dev mode with hot reload: run `npm start` for the API and `cd client && npm run dev` for Vite (proxies `/api` to :3001).

## Tests

```bash
npm test        # node --test server/
```

## Admin

Admin endpoints (`/api/admin/*`) require the header `x-admin-key`. Default key: `crorerupee-admin` — set `ADMIN_KEY` env var in production.

## Roadmap (production phase)

- Real payments (UPI / Razorpay) replacing the demo checkout
- Email + password accounts (ownership currently verified by name + contact pair)
- BigQuery/GA4 event tracking for purchase/edit/resale funnels
- Image tile serving + CDN for the canvas at scale