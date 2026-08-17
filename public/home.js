'use strict';

/* ================= state ================= */

const S = {
  info: null,
  areas: [],
  stats: null,
  view: { scale: 1, ox: 0, oy: 0 },
  mode: 'explore', // explore | buy
  sel: null, // {wx0, wy0, wx1, wy1} world coords while dragging
  images: new Map(),
  drag: null, // {px, py, moved}
  pointers: new Map(),
  pinch: null,
  wrap: null,
  canvas: null,
  ctx: null,
  tooltip: null,
  lastAreasKey: '',
  dpr: 1,
  imgCache: new Map(), // url -> Promise<HTMLImageElement>
  listed: new Map(), // areaId -> {price, seller}
  gifs: new Map(), // areaId -> {frames, delays, frameMap, idx, t}
  timeSlice: null, // Date threshold for the time machine (null = now)
  timeMaxDays: 0,
  lastGifTick: 0,
  gifRedrawNeeded: false,
};

const MIN_SCALE_EXTRA = 1.15;
const MAX_SCALE = 64;
const SELECT_COLOR = '#ff9933';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function isDarkColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 150;
}

function worldToScreen(wx, wy) {
  return { x: wx * S.view.scale + S.view.ox, y: wy * S.view.scale + S.view.oy };
}
function screenToWorld(sx, sy) {
  return { x: (sx - S.view.ox) / S.view.scale, y: (sy - S.view.oy) / S.view.scale };
}

/* ================= image loading ================= */

function loadImage(url) {
  if (S.imgCache.has(url)) return S.imgCache.get(url);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { S.images.set(url, img); resolve(img); };
    img.onerror = reject;
    img.src = url;
  });
  S.imgCache.set(url, p);
  return p;
}

/* ================= canvas setup ================= */

function setupCanvas() {
  S.wrap = document.getElementById('canvas-wrap');
  S.canvas = document.getElementById('canvas-el');
  S.ctx = S.canvas.getContext('2d');
  S.tooltip = document.getElementById('canvas-tooltip');
  resizeCanvas();
  fitView();
  attachCanvasEvents();
}

function resizeCanvas() {
  const w = S.wrap.clientWidth;
  const h = S.wrap.clientHeight;
  S.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  S.canvas.width = Math.round(w * S.dpr);
  S.canvas.height = Math.round(h * S.dpr);
}

function fitView() {
  const w = S.wrap.clientWidth;
  const h = S.wrap.clientHeight;
  const scale = Math.min(w / S.info.width, h / S.info.height) * 0.98;
  S.view.scale = scale;
  S.view.ox = (w - S.info.width * scale) / 2;
  S.view.oy = (h - S.info.height * scale) / 2;
}

/* ================= drawing ================= */

function draw() {
  const { ctx } = S;
  const W = S.wrap.clientWidth;
  const H = S.wrap.clientHeight;
  ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff'; // the canvas is pure white — logos and memes pop on it
  ctx.fillRect(0, 0, W, H);

  const { scale, ox, oy } = S.view;
  const vx0 = -ox / scale;
  const vy0 = -oy / scale;
  const vx1 = (W - ox) / scale;
  const vy1 = (H - oy) / scale;

  // faint grid — barely-there guides (4-6% opacity)
  if (scale >= 8) {
    const step = scale >= 32 ? 10 : 50;
    ctx.strokeStyle = scale >= 32 ? 'rgba(20,20,46,0.05)' : 'rgba(20,20,46,0.04)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let gx = Math.max(0, Math.floor(vx0 / step) * step); gx <= Math.min(S.info.width, vx1); gx += step) {
      const sx = Math.round(gx * scale + ox) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, H);
    }
    for (let gy = Math.max(0, Math.floor(vy0 / step) * step); gy <= Math.min(S.info.height, vy1); gy += step) {
      const sy = Math.round(gy * scale + oy) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(W, sy);
    }
    ctx.stroke();
  }

  const inTimeSlice = (a) => !S.timeSlice || new Date(a.created_at) <= S.timeSlice;
  const now = performance.now();

  // areas — drawn borderless and contiguous: images bleed into each other
  for (const a of S.areas) {
    if (!inTimeSlice(a)) continue;
    const sx0 = Math.round(a.x * scale + ox);
    const sy0 = Math.round(a.y * scale + oy);
    const sx1 = Math.ceil((a.x + a.w) * scale + ox);
    const sy1 = Math.ceil((a.y + a.h) * scale + oy);
    if (sx1 < 0 || sy1 < 0 || sx0 > W || sy0 > H) continue;
    const dw = sx1 - sx0;
    const dh = sy1 - sy0;
    if (a.content_removed) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(sx0, sy0, dw, dh);
    } else if (a.kind === 'image' || a.kind === 'gif') {
      const img = S.images.get(a.image_url);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx0, sy0, dw, dh);
        ctx.clip();
        drawImageCover(ctx, img, sx0, sy0, dw, dh);
        ctx.restore();
      } else {
        ctx.fillStyle = '#d6d6e4';
        ctx.fillRect(sx0, sy0, dw, dh);
        loadImage(a.image_url).catch(() => {});
      }
      // animated GIFs: paint the live frame on top
      const gif = S.gifs.get(a.id);
      if (a.kind === 'gif' && gif && gif.frames.length) {
        const fr = gif.frames[gif.frameMap[gif.idx] ?? 0];
        if (fr && fr.complete) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(sx0, sy0, dw, dh);
          ctx.clip();
          drawImageCover(ctx, fr, sx0, sy0, dw, dh);
          ctx.restore();
        }
      }
    } else {
      const bg = a.kind === 'color' || a.kind === 'text' ? (a.color || '#94a3b8') : '#d6d6e4';
      ctx.fillStyle = bg;
      ctx.fillRect(sx0, sy0, dw, dh);
      if (a.kind === 'text' || a.kind === 'emoji') {
        const txt = a.kind === 'emoji' ? a.emoji : a.text_content;
        if (txt && dh >= 10) {
          const fontPx = clamp(dh * 0.72, 8, scale * 1.7);
          ctx.font = `${fontPx}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const dark = isDarkColor(bg);
          ctx.fillStyle = dark ? 'rgba(0,0,0,0.35)' : 'rgba(20,20,46,0.55)';
          const cx = sx0 + dw / 2;
          const cy = sy0 + dh / 2;
          ctx.fillText(txt, cx + 1, cy + 1);
          ctx.fillStyle = dark ? '#ffffff' : '#1a1a2e';
          const text = a.kind === 'emoji' ? txt : ellipsize(ctx, txt, dw - 10);
          ctx.fillText(text, cx, cy);
        }
      }
    }
    // founder star
    if (isFounder(a) && scale >= 5 && dw >= 26 && dh >= 26) {
      ctx.font = `${clamp(dw * 0.24, 10, 18)}px Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('★', sx0 + 3, sy0 + 2);
    }
    // pulsating gold border on marketplace listings — flippers want attention
    const listing = S.listed.get(a.id);
    if (listing && dw > 4 && dh > 4) {
      const pulse = 0.5 + 0.35 * Math.sin(now / 260);
      ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
      ctx.lineWidth = Math.max(1.5, Math.min(3, scale * 0.06));
      ctx.strokeRect(sx0 + 1, sy0 + 1, dw - 2, dh - 2);
    }
  }

  // hover outline in explore mode
  if (S.mode === 'explore' && S.hoverArea && inTimeSlice(S.hoverArea)) {
    const a = S.hoverArea;
    const sx0 = Math.round(a.x * scale + ox);
    const sy0 = Math.round(a.y * scale + oy);
    const sx1 = Math.ceil((a.x + a.w) * scale + ox);
    const sy1 = Math.ceil((a.y + a.h) * scale + oy);
    ctx.strokeStyle = 'rgba(20,20,46,0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx0 + 0.75, sy0 + 0.75, sx1 - sx0 - 1.5, sy1 - sy0 - 1.5);
  }

  // selection
  if (S.sel) {
    const a = S.sel;
    const sx0 = Math.round(Math.min(a.wx0, a.wx1) * scale + ox);
    const sy0 = Math.round(Math.min(a.wy0, a.wy1) * scale + oy);
    const sx1 = Math.ceil(Math.max(a.wx0, a.wx1) * scale + ox);
    const sy1 = Math.ceil(Math.max(a.wy0, a.wy1) * scale + oy);
    ctx.fillStyle = 'rgba(20,20,46,0.22)';
    ctx.fillRect(0, 0, W, sy0);
    ctx.fillRect(0, sy1, W, H - sy1);
    ctx.fillRect(0, sy0, sx0, sy1 - sy0);
    ctx.fillRect(sx1, sy0, W - sx1, sy1 - sy0);
    ctx.strokeStyle = SELECT_COLOR;
    ctx.lineWidth = 2;
    ctx.strokeRect(sx0 + 1, sy0 + 1, sx1 - sx0 - 2, sy1 - sy0 - 2);
    const w = Math.max(0, Math.round(Math.abs(a.wx1 - a.wx0)));
    const h = Math.max(0, Math.round(Math.abs(a.wy1 - a.wy0)));
    const price = w * h * S.info.pixelPrice;
    const label = `${w}×${h} = ${fmtINR(price)}`;
    ctx.font = '700 13px Inter, sans-serif';
    const tw = ctx.measureText(label).width + 18;
    const ly = sy0 > 34 ? sy0 - 30 : sy1 + 6;
    ctx.fillStyle = SELECT_COLOR;
    roundRect(ctx, sx0 + 2, ly, tw, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#16162e';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx0 + 11, ly + 12.5);
  }

  S.hoverArea = null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipsize(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function drawImageCover(ctx, img, dx, dy, dw, dh) {
  const ir = img.naturalWidth / img.naturalHeight;
  const ar = dw / dh;
  let sx, sy, sw, sh;
  if (ir > ar) {
    sh = img.naturalHeight;
    sw = img.naturalHeight * ar;
    sx = (img.naturalWidth - sw) / 2;
    sy = 0;
  } else {
    sw = img.naturalWidth;
    sh = img.naturalWidth / ar;
    sx = 0;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function isFounder(a) {
  return S.info && a.id <= S.info.founderLimit && !a.is_house;
}

function areaAt(wx, wy) {
  for (let i = S.areas.length - 1; i >= 0; i--) {
    const a = S.areas[i];
    if (wx >= a.x && wx < a.x + a.w && wy >= a.y && wy < a.y + a.h) return a;
  }
  return null;
}

/* ================= GIF animation ================= */

function parseGifMeta(a) {
  try { return a.gif_meta ? JSON.parse(a.gif_meta) : null; } catch { return null; }
}

async function loadGifArea(a) {
  const meta = parseGifMeta(a);
  if (!meta || !meta.dir) return;
  if (S.gifs.has(a.id)) return;
  try {
    const manifest = await fetchJSON(`/uploads/${meta.dir}/manifest.json`);
    const frames = [];
    for (const f of manifest.frameMap) {
      frames.push(await loadImage(`/uploads/${meta.dir}/f${f}.png`));
    }
    S.gifs.set(a.id, { frames, delays: manifest.delays, frameMap: manifest.frameMap, idx: 0, t: 0 });
  } catch { /* gif frames unavailable — static image shows instead */ }
}

function gifLoop(ts) {
  requestAnimationFrame(gifLoop);
  if (!S.gifs.size) return;
  const dt = ts - S.lastGifTick;
  if (dt < 40) return;
  S.lastGifTick = ts;
  let dirty = false;
  for (const [id, g] of S.gifs) {
    g.t += dt;
    while (g.delays[g.idx] && g.t >= g.delays[g.idx]) {
      g.t -= g.delays[g.idx];
      g.idx = (g.idx + 1) % g.frames.length;
      dirty = true;
    }
  }
  if (dirty) draw();
}

/* ================= events ================= */

function attachCanvasEvents() {
  const wrap = S.wrap;

  wrap.addEventListener('pointerdown', (e) => {
    wrap.setPointerCapture(e.pointerId);
    S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (S.pointers.size === 2) {
      const pts = [...S.pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      S.pinch = { d, scale: S.view.scale, mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2 };
      return;
    }
    const rect = wrap.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(sx, sy);
    if (S.mode === 'buy') {
      S.sel = { wx0: w.x, wy0: w.y, wx1: w.x, wy1: w.y };
      wrap.classList.add('selecting');
    } else {
      S.drag = { px: e.clientX, py: e.clientY, moved: false };
      wrap.classList.add('panning');
    }
  });

  wrap.addEventListener('pointermove', (e) => {
    const rect = wrap.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(sx, sy);

    if (S.pointers.has(e.pointerId)) S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (S.pinch && S.pointers.size === 2) {
      const pts = [...S.pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const newScale = clamp(S.pinch.scale * (d / S.pinch.d), minScale(), MAX_SCALE);
      const rect2 = wrap.getBoundingClientRect();
      const cxp = mx - rect2.left;
      const cyp = my - rect2.top;
      const wx = (cxp - S.view.ox) / S.view.scale;
      const wy = (cyp - S.view.oy) / S.view.scale;
      S.view.scale = newScale;
      S.view.ox = cxp - wx * newScale;
      S.view.oy = cyp - wy * newScale;
      draw();
      return;
    }

    if (S.pointers.size === 1) {
      const p = [...S.pointers.values()][0];
      if (S.drag) {
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        if (Math.abs(e.clientX - S.drag.px) + Math.abs(e.clientY - S.drag.py) > 3) S.drag.moved = true;
        S.view.ox += dx;
        S.view.oy += dy;
        S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        draw();
        return;
      }
      if (S.sel) {
        const c = clampRect(w.x, w.y);
        S.sel.wx1 = c.x;
        S.sel.wy1 = c.y;
        draw();
        return;
      }
    }

    // hover tooltip
    const a = areaAt(w.x, w.y);
    S.hoverArea = a;
    const coordTxt = `${Math.floor(w.x)}, ${Math.floor(w.y)}`;
    if (S.mode === 'buy') {
      showTooltip(coordTxt, a, sx, sy, true);
    } else {
      showTooltip(coordTxt, a, sx, sy);
    }
    draw();
  });

  const endPointer = (e) => {
    S.pointers.delete(e.pointerId);
    S.pinch = null;
    if (S.drag) {
      const wasPan = S.drag.moved;
      S.drag = null;
      wrap.classList.remove('panning');
      if (!wasPan && S.mode === 'explore') {
        const rect = wrap.getBoundingClientRect();
        const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        const a = areaAt(w.x, w.y);
        if (a && (!S.timeSlice || new Date(a.created_at) <= S.timeSlice)) openAreaPopup(a);
      }
      return;
    }
    if (S.sel) {
      wrap.classList.remove('selecting');
      const sel = S.sel;
      S.sel = null;
      const x0 = Math.floor(Math.min(sel.wx0, sel.wx1));
      const y0 = Math.floor(Math.min(sel.wy0, sel.wy1));
      const x1 = Math.ceil(Math.max(sel.wx0, sel.wx1));
      const y1 = Math.ceil(Math.max(sel.wy0, sel.wy1));
      const w = x1 - x0;
      const h = y1 - y0;
      if (w < S.info.minSelect || h < S.info.minSelect) {
        toast(`Selection must be at least ${S.info.minSelect}×${S.info.minSelect} pixels.`);
      } else {
        openBuyModal({ x: x0, y: y0, w, h });
      }
      draw();
    }
  };

  wrap.addEventListener('pointerup', endPointer);
  wrap.addEventListener('pointercancel', endPointer);

  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = wrap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = Math.exp(-e.deltaY * 0.0013);
    zoomAt(mx, my, factor);
  }, { passive: false });

  wrap.addEventListener('dblclick', (e) => {
    const rect = wrap.getBoundingClientRect();
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, 2);
  });

  wrap.addEventListener('pointerleave', () => {
    S.tooltip.style.display = 'none';
  });

  window.addEventListener('resize', () => {
    resizeCanvas();
    draw();
  });
}

function clampRect(wx, wy) {
  return {
    x: clamp(wx, 0, S.info.width),
    y: clamp(wy, 0, S.info.height),
  };
}

function minScale() {
  return Math.min(S.wrap.clientWidth / S.info.width, S.wrap.clientHeight / S.info.height) * MIN_SCALE_EXTRA * 0.9;
}

function zoomAt(mx, my, factor) {
  const newScale = clamp(S.view.scale * factor, minScale(), MAX_SCALE);
  const wx = (mx - S.view.ox) / S.view.scale;
  const wy = (my - S.view.oy) / S.view.scale;
  S.view.scale = newScale;
  S.view.ox = mx - wx * newScale;
  S.view.oy = my - wy * newScale;
  draw();
}

function showTooltip(coords, area, sx, sy, buying = false) {
  const t = S.tooltip;
  let inner = `<span class="tt-coords">${coords}</span>`;
  if (area) {
    const listing = S.listed.get(area.id);
    inner += `<span class="tt-title">${esc(areaContentText(area))}${area.kind === 'gif' ? ' 🎞️' : ''}</span>`;
    inner += `<span class="tt-owner">${esc(area.owner_name)}${isFounder(area) ? ' ★' : ''}${area.social ? ' <span class="tt-verified" title="Verified profile">✓</span>' : ''}${area.group_tag ? ` <span class="tt-clan">[${esc(area.group_tag)}]</span>` : ''}</span>`;
    if (listing) inner += `<span class="tt-listing">🟡 Listed for ${fmtINR(listing.price)} by ${esc(listing.seller)} — buy it now</span>`;
    if (buying) inner += `<span class="tt-owned">Already owned — pick an empty rectangle</span>`;
  } else if (buying) {
    inner += `<span class="tt-empty">Empty — click and drag to claim</span>`;
  }
  t.innerHTML = inner;
  t.style.display = 'block';
  const pad = 14;
  let x = sx + pad;
  let y = sy + pad;
  const r = t.getBoundingClientRect();
  const wr = S.wrap.getBoundingClientRect();
  if (x + r.width > wr.right - wr.left - 8) x = sx - r.width - pad;
  if (y + r.height > wr.bottom - wr.top - 8) y = sy - r.height - pad;
  t.style.left = x + 'px';
  t.style.top = y + 'px';
}

/* ================= data refresh ================= */

async function refreshAll() {
  try {
    const [areas, stats, market] = await Promise.all([fetchJSON('/api/areas'), fetchJSON('/api/stats'), fetchJSON('/api/marketplace')]);
    S.areas = areas;
    S.stats = stats;
    renderStats(stats);
    S.listed = new Map(market.map((m) => [m.area_id, { price: m.price, seller: m.seller_name }]));
    for (const a of areas) if (a.kind === 'gif') loadGifArea(a);
    const key = areas.map((a) => `${a.id}:${a.content_removed}:${a.kind}:${a.color}:${a.emoji}:${a.text_content}:${a.image_path}`).join('|');
    if (key !== S.lastAreasKey) {
      S.lastAreasKey = key;
      draw();
    }
    refreshFeed();
    refreshLeaders();
    refreshTickerItems();
  } catch { /* offline — keep last state */ }
}

function renderStats(st) {
  const sold = document.getElementById('stat-sold');
  const left = document.getElementById('stat-left');
  const areas = document.getElementById('stat-areas');
  const fill = document.getElementById('progress-fill');
  const note = document.getElementById('progress-note');
  sold.textContent = st.pixelsSold.toLocaleString('en-IN');
  left.textContent = st.pixelsRemaining.toLocaleString('en-IN');
  areas.textContent = st.areaCount.toLocaleString('en-IN');
  const pct = Math.min(100, st.percentSold);
  fill.style.width = pct + '%';
  fill.parentElement.setAttribute('aria-valuenow', pct.toFixed(2));
  if (pct >= 99) note.textContent = `🔥 FINAL 1% — reserved for the live auction. Watch this space.`;
  else if (pct >= 90) note.textContent = `🔥 ${st.pixelsRemaining.toLocaleString('en-IN')} pixels left — the last-pixel watch is ON`;
  else if (pct >= 50) note.textContent = `More than half of Indian internet history is claimed (${pct.toFixed(2)}%)`;
  else note.textContent = `${pct.toFixed(2)}% of Indian internet history claimed`;
}

let feedItems = [];

async function refreshFeed() {
  try {
    const feed = await fetchJSON('/api/feed?limit=18');
    const list = document.getElementById('feed-list');
    if (!list) return;
    if (!feed.length) {
      list.innerHTML = '<p style="font-size:13px;color:var(--text-soft)">Nothing yet. The canvas is waiting for its first owner.</p>';
      return;
    }
    feedItems = feed;
    list.innerHTML = feed.map(feedLine).join('');
  } catch { /* keep */ }
}

function feedLine(e) {
  const when = timeAgo(e.created_at);
  const size = `${e.w}×${e.h}`;
  let line;
  if (e.type === 'purchase') line = `🚀 <b>${esc(e.actor_name)}</b> claimed ${size} px for <span class="amt">${fmtINR(e.amount)}</span>`;
  else if (e.type === 'edit') line = `✏️ <b>${esc(e.actor_name)}</b> updated their ${size} px area`;
  else if (e.type === 'resale') line = `🔄 <b>${esc(e.actor_name)}</b> bought ${size} px from the marketplace for <span class="amt">${fmtINR(e.amount)}</span>`;
  else if (e.type === 'listed') line = `🏷️ <b>${esc(e.seller_name)}</b> listed ${size} px for <span class="amt">${fmtINR(e.amount)}</span>`;
  else line = `📣 something happened`;
  return `<div class="feed-item">${line}<div class="when">${when}</div></div>`;
}

/* ================= Top Landowners (land-grab) ================= */

async function refreshLeaders() {
  try {
    const wall = await fetchJSON('/api/leaderboard?limit=5');
    const list = document.getElementById('wall-list');
    if (!list) return;
    if (!wall.length) {
      list.innerHTML = '<p style="font-size:13px;color:var(--text-soft)">No owners yet. The first spender takes the throne.</p>';
      return;
    }
    const top = Math.max(1, wall[0].pixels || 1);
    list.innerHTML = wall.map((w, i) => {
      const pct = clamp(((w.pixels || 0) / top) * 100, 2, 100);
      const dethrone = i === 0 ? '' : `<div class="dethrone">Need ${(top - (w.pixels || 0)).toLocaleString('en-IN')} more px to dethrone <b>${esc(w.owner_name)}</b> from #1</div>`;
      const medal = ['🥇', '🥈', '🥉', '4', '5'][i];
      return `
        <div class="wall-item">
          <div class="wall-row">
            <span class="wall-rank">${medal}</span>
            <div class="wall-name"><a href="/user/${encodeURIComponent(w.owner_name)}">${esc(w.owner_name)}</a>${w.founder ? ' <span class="founder-badge">FOUNDER</span>' : ''}</div>
            <div class="wall-px">${(w.pixels || 0).toLocaleString('en-IN')} px</div>
          </div>
          <div class="wall-bar"><div class="wall-bar-fill" style="width:${pct}%"></div></div>
          <div class="wall-sub">${fmtINR(w.spend)} · ${w.areas} area${w.areas === 1 ? '' : 's'}</div>
          ${dethrone}
        </div>`;
    }).join('');
  } catch { /* keep */ }
}

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/* ================= ticker ================= */

function refreshTickerItems() {
  const inner = document.getElementById('ticker-inner');
  if (!inner || !feedItems.length) return;
  const items = feedItems.map((e) => {
    const amt = fmtINR(e.amount);
    if (e.type === 'purchase') return `🚀 ${esc(e.actor_name)} claimed ${e.w}×${e.h} px for ${amt}`;
    if (e.type === 'edit') return `✏️ ${esc(e.actor_name)} updated their area (${amt})`;
    if (e.type === 'resale') return `🔄 ${esc(e.actor_name)} bought pixels from the marketplace for ${amt}`;
    if (e.type === 'listed') return `🏷️ ${esc(e.seller_name)} listed ${e.w}×${e.h} px for ${amt}`;
    return `📣 ${esc(e.actor_name || 'someone')} did something`;
  });
  const html = items.map((t) => `<span>${t}</span>`).join('');
  inner.innerHTML = html + html;
}

/* ================= time machine ================= */

function setupTimeMachine() {
  const slider = document.getElementById('time-slider');
  const label = document.getElementById('time-label');
  const nowBtn = document.getElementById('time-now');
  if (!slider) return;
  const first = S.areas.reduce((m, a) => Math.min(m, new Date(a.created_at).getTime()), Date.now());
  S.timeMaxDays = Math.max(1, Math.ceil((Date.now() - first) / 86400000));
  slider.max = S.timeMaxDays;
  slider.value = S.timeMaxDays;

  const apply = () => {
    const v = Number(slider.value);
    if (v >= S.timeMaxDays) {
      S.timeSlice = null;
      label.textContent = 'Now';
      slider.classList.remove('active');
    } else {
      S.timeSlice = new Date(Date.now() - (S.timeMaxDays - v) * 86400000);
      label.textContent = `Day ${v}`;
      slider.classList.add('active');
    }
    draw();
  };
  slider.addEventListener('input', apply);
  nowBtn.addEventListener('click', () => { slider.value = S.timeMaxDays; apply(); });
}

/* ================= buy mode toggle ================= */

function setMode(mode) {
  S.mode = mode;
  const btn = document.getElementById('btn-buy');
  const hint = document.getElementById('mode-hint');
  S.sel = null;
  if (mode === 'buy') {
    btn.textContent = '✖ Exit Buy Mode';
    btn.setAttribute('aria-pressed', 'true');
    hint.innerHTML = 'Drag to select an empty rectangle — <strong>₹10 per pixel</strong> (₹30 for animated). Min 10×10.';
    S.wrap.classList.add('selecting');
  } else {
    btn.textContent = '🖱️ Select & Buy Pixels';
    btn.setAttribute('aria-pressed', 'false');
    hint.innerHTML = 'Scroll to zoom · Drag to pan · <strong>Click an empty spot to claim it</strong>';
    S.wrap.classList.remove('selecting');
  }
  draw();
}

/* ================= modal helpers ================= */

function closeModal(el) {
  if (el && el.parentElement) el.remove();
}

/* ================= buy modal ================= */

function openBuyModal(rect) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const pxCount = rect.w * rect.h;
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buy pixels">
      <div class="modal-head">
        <div>
          <h3>Claim these pixels</h3>
          <div class="coords">(${rect.x}, ${rect.y}) · ${rect.w} × ${rect.h} px</div>
        </div>
        <button class="modal-close" aria-label="Close">×</button>
      </div>
      <div class="modal-body">
        <div class="price-banner">
          <span class="px-info"><b>${pxCount}</b> pixels</span>
          <span class="px-price" id="buy-price">${fmtINR(pxCount * S.info.pixelPrice)}</span>
        </div>
        <div id="buy-form">
          <div class="form-error" id="buy-error"></div>
          <div class="field">
            <label for="buy-name">Display name</label>
            <input type="text" id="buy-name" maxlength="40" placeholder="e.g. Rahul, Chai Point, Mystery Cow" autocomplete="nickname">
            <span class="hint">Shown publicly on the canvas. Keep it clean — it's going down in history.</span>
          </div>
          <div class="field">
            <label for="buy-contact">Email or phone</label>
            <input type="text" id="buy-contact" maxlength="60" placeholder="you@example.com or +91..." autocomplete="email">
            <span class="hint">Proves ownership. Needed to edit or sell this area later.</span>
          </div>
          <div class="field">
            <label>What goes on your pixels?</label>
            <div class="tabs" role="tablist">
              <button class="tab active" data-tab="color">Color</button>
              <button class="tab" data-tab="emoji">Emoji</button>
              <button class="tab" data-tab="text">Text</button>
              <button class="tab" data-tab="image">Image</button>
              <button class="tab tab-gif" data-tab="gif">Animated GIF</button>
            </div>
            <div class="tab-pane active" data-pane="color">
              <input type="color" id="buy-color" value="#3b82f6" style="width:60px;height:40px;border:1.5px solid var(--line);border-radius:8px;background:#fff;cursor:pointer">
              <div class="swatches" id="buy-swatches"></div>
            </div>
            <div class="tab-pane" data-pane="emoji">
              <input type="text" id="buy-emoji" maxlength="8" placeholder="Pick or type an emoji" style="width:100%;padding:11px 13px;border:1.5px solid var(--line);border-radius:8px;font-size:18px">
              <div class="emoji-grid" id="buy-emojis"></div>
            </div>
            <div class="tab-pane" data-pane="text">
              <input type="text" id="buy-text" maxlength="80" placeholder="Your message, up to 80 characters" style="width:100%;padding:11px 13px;border:1.5px solid var(--line);border-radius:8px;font-size:15px">
            </div>
            <div class="tab-pane" data-pane="image">
              <input type="file" id="buy-file" accept="image/png,image/jpeg,image/webp" style="font-size:13.5px">
              <div class="crop-tool" id="crop-tool" style="display:none">
                <div class="crop-stage" id="crop-stage"><canvas id="crop-canvas"></canvas></div>
                <div class="crop-controls">
                  <span>🔍 zoom</span>
                  <input type="range" id="crop-zoom" min="50" max="400" value="100">
                  <span id="crop-hint">drag to position</span>
                </div>
                <div class="pixel-preview-wrap">
                  <span class="pixel-preview-label">Exact look on the canvas (pixelated)</span>
                  <canvas id="pixel-preview"></canvas>
                </div>
              </div>
            </div>
            <div class="tab-pane" data-pane="gif">
              <input type="file" id="buy-gif" accept="image/gif" style="font-size:13.5px">
              <span class="hint">A neon "SALE" sign, a dancing meme — animated zones cost <strong>₹${S.info.animatedPixelPrice}/pixel</strong>. Max 60 frames, 400×400 px.</span>
              <div class="gif-preview-wrap" id="gif-preview-wrap" style="display:none"><img id="gif-preview" alt="GIF preview"></div>
            </div>
          </div>
          <div class="field">
            <label for="buy-social">X / LinkedIn (optional) <span class="hint">— gets you a ✓ verified mark on your area</span></label>
            <input type="text" id="buy-social" maxlength="200" placeholder="@yourhandle or profile URL">
          </div>
          <div class="field">
            <label for="buy-tag">Group / Clan tag (optional) <span class="hint">— e.g. [RCB Fans], [BITS Pilani]</span></label>
            <input type="text" id="buy-tag" maxlength="30" placeholder="[Your Clan]">
          </div>
          <div class="field">
            <label for="buy-link">Link (optional) <span class="hint">— what people visit when they click your area</span></label>
            <input type="text" id="buy-link" maxlength="300" placeholder="https://your-business.in">
          </div>
        </div>
        <div id="buy-upi" style="display:none">
          <div class="upi-sheet">
            <div class="upi-logo">UPI</div>
            <div class="upi-amount" id="buy-upi-amount">${fmtINR(pxCount * S.info.pixelPrice)}</div>
            <div class="upi-to">paying to <b>demo@crorerupee</b></div>
            <div class="upi-note">🧪 Demo payment — no real money moves in this POC. Tap pay and enjoy the confetti.</div>
            <button class="btn btn-green" id="buy-pay" style="width:100%">Pay ${fmtINR(pxCount * S.info.pixelPrice)} · Demo</button>
            <p style="font-size:12px;color:var(--text-soft);margin-top:10px">UPI apps will work at launch. Cards are coming too.</p>
          </div>
        </div>
        <div id="buy-success" style="display:none">
          <div class="success-view">
            <div class="success-check">✓</div>
            <h3>You own ${pxCount} pixels of internet history!</h3>
            <p id="buy-success-msg"></p>
            <div class="share-row" id="buy-share-row"></div>
          </div>
        </div>
      </div>
      <div class="modal-foot" id="buy-foot">
        <button class="btn" id="buy-cancel">Cancel</button>
        <button class="btn btn-primary" id="buy-next">Continue to payment →</button>
      </div>
    </div>`;

  document.body.appendChild(backdrop);

  const priceEl = backdrop.querySelector('#buy-price');
  const payBtn = backdrop.querySelector('#buy-pay');
  const upiAmount = backdrop.querySelector('#buy-upi-amount');
  const updatePrice = () => {
    const kind = getKind();
    const per = kind === 'gif' ? S.info.animatedPixelPrice : S.info.pixelPrice;
    const total = pxCount * per;
    priceEl.textContent = fmtINR(total);
    payBtn.textContent = `Pay ${fmtINR(total)} · Demo`;
    upiAmount.textContent = fmtINR(total);
  };

  // swatches + emojis
  const swatchColors = ['#ef4444', '#f97316', '#ff9933', '#facc15', '#22c55e', '#138808', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#1a1a2e', '#94a3b8', '#ffffff'];
  const swatchBox = backdrop.querySelector('#buy-swatches');
  swatchColors.forEach((c) => {
    const b = document.createElement('button');
    b.className = 'swatch-btn' + (c === '#3b82f6' ? ' selected' : '');
    b.style.background = c;
    b.type = 'button';
    b.setAttribute('aria-label', `Color ${c}`);
    b.addEventListener('click', () => {
      backdrop.querySelectorAll('.swatch-btn').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      backdrop.querySelector('#buy-color').value = c;
    });
    swatchBox.appendChild(b);
  });
  const emojiList = ['😀','😂','🔥','🚀','❤️','💯','⭐','🦁','🐘','🐅','🥭','☕','🍛','🏏','🎬','🎵','🏆','💰','🪙','🙏','🕉️','🌏','🎉','🛕'];
  const emojiBox = backdrop.querySelector('#buy-emojis');
  emojiList.forEach((em) => {
    const b = document.createElement('button');
    b.className = 'emoji-btn';
    b.textContent = em;
    b.type = 'button';
    b.addEventListener('click', () => {
      backdrop.querySelectorAll('.emoji-btn').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      backdrop.querySelector('#buy-emoji').value = em;
    });
    emojiBox.appendChild(b);
  });

  // tabs
  backdrop.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      backdrop.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      backdrop.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      backdrop.querySelector(`[data-pane="${tab.dataset.tab}"]`).classList.add('active');
      updatePrice();
    });
  });

  // crop tool
  const crop = makeCropTool(backdrop, rect);

  // gif preview
  const gifInput = backdrop.querySelector('#buy-gif');
  gifInput.addEventListener('change', () => {
    const f = gifInput.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast('GIF must be under 5 MB.'); return; }
    if (f.type !== 'image/gif') { toast('That file is not a GIF.'); return; }
    backdrop.querySelector('#gif-preview-wrap').style.display = 'block';
    backdrop.querySelector('#gif-preview').src = URL.createObjectURL(f);
  });

  // close
  backdrop.querySelector('.modal-close').addEventListener('click', () => backdrop.remove());
  backdrop.querySelector('#buy-cancel').addEventListener('click', () => backdrop.remove());
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

  const errEl = backdrop.querySelector('#buy-error');
  const showErr = (msg) => { errEl.textContent = msg; errEl.classList.add('show'); };
  const clearErr = () => errEl.classList.remove('show');

  const getKind = () => backdrop.querySelector('.tab.active').dataset.tab;

  backdrop.querySelector('#buy-next').addEventListener('click', () => {
    clearErr();
    const name = backdrop.querySelector('#buy-name').value.trim();
    const contact = backdrop.querySelector('#buy-contact').value.trim();
    if (name.length < 2 || name.length > 40) return showErr('Display name must be 2-40 characters.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) && !/^[0-9+\-\s]{8,15}$/.test(contact)) {
      return showErr('Enter a valid email or phone number.');
    }
    const kind = getKind();
    if (kind === 'emoji' && !backdrop.querySelector('#buy-emoji').value.trim()) return showErr('Pick an emoji.');
    if (kind === 'text' && !backdrop.querySelector('#buy-text').value.trim()) return showErr('Write something for your pixels.');
    if (kind === 'image' && !crop.blob) return showErr('Choose an image first.');
    if (kind === 'gif' && !gifInput.files[0]) return showErr('Pick a .gif file first.');
    // show UPI
    backdrop.querySelector('#buy-form').style.display = 'none';
    backdrop.querySelector('#buy-upi').style.display = 'block';
    backdrop.querySelector('#buy-next').style.display = 'none';
    backdrop.querySelector('#buy-cancel').textContent = 'Close';
    Sound.ensure();
  });

  backdrop.querySelector('#buy-pay').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Processing demo payment…';
    try {
      await new Promise((r) => setTimeout(r, 1200));
      const fd = new FormData();
      fd.append('x', rect.x);
      fd.append('y', rect.y);
      fd.append('w', rect.w);
      fd.append('h', rect.h);
      fd.append('ownerName', backdrop.querySelector('#buy-name').value.trim());
      fd.append('contact', backdrop.querySelector('#buy-contact').value.trim());
      const kind = getKind();
      fd.append('kind', kind);
      if (kind === 'color') fd.append('color', backdrop.querySelector('#buy-color').value);
      if (kind === 'emoji') fd.append('emoji', backdrop.querySelector('#buy-emoji').value.trim());
      if (kind === 'text') fd.append('textContent', backdrop.querySelector('#buy-text').value.trim());
      if (kind === 'image') fd.append('image', crop.blob, 'pixels.png');
      if (kind === 'gif') fd.append('image', gifInput.files[0]);
      const social = backdrop.querySelector('#buy-social').value.trim();
      if (social) fd.append('social', social);
      const tag = backdrop.querySelector('#buy-tag').value.trim();
      if (tag) fd.append('groupTag', tag);
      const link = backdrop.querySelector('#buy-link').value.trim();
      if (link) fd.append('link', link);
      const res = await fetchJSON('/api/purchase', { method: 'POST', body: fd });
      showSuccess(backdrop, res, kind);
      if (window.gtag) gtag('event', 'purchase', { currency: 'INR', value: res.price, item: `area_${res.area.id}`, kind });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = `Pay ${fmtINR(pxCount * (getKind() === 'gif' ? S.info.animatedPixelPrice : S.info.pixelPrice))} · Demo`;
      backdrop.querySelector('#buy-upi').style.display = 'none';
      backdrop.querySelector('#buy-form').style.display = 'block';
      backdrop.querySelector('#buy-next').style.display = '';
      showErr(err.message || 'Payment failed. Try again.');
    }
  });

  function showSuccess(backdrop, res, kind) {
    const areaUrl = `${location.origin}/area/${res.area.id}`;
    const ogUrl = `${location.origin}/og/area/${res.area.id}.png`;
    backdrop.querySelector('#buy-upi').style.display = 'none';
    backdrop.querySelector('#buy-foot').style.display = 'none';
    const msg = backdrop.querySelector('#buy-success-msg');
    msg.innerHTML = `Area #${res.area.id} at (${rect.x}, ${rect.y}) — ${fmtINR(res.price)}. It's live on the canvas right now.` +
      (kind === 'gif' ? `<br><br>🎞️ <b>Animated area — it's already dancing on the canvas.</b>` : '') +
      (res.founder ? `<br><br>🎖️ <b>You are one of the first ${S.info.founderLimit} buyers — the FOUNDER badge is yours forever.</b>` : '');
    const shareRow = backdrop.querySelector('#buy-share-row');
    const shareText = `I just bought ${rect.w * rect.h} pixels of Indian internet history on the Crore Rupee Homepage! 🚀 Own a piece of it: ${areaUrl}`;
    const wa = document.createElement('a');
    wa.className = 'share-btn share-wa';
    wa.target = '_blank';
    wa.rel = 'noopener';
    wa.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    wa.textContent = 'WhatsApp';
    const x = document.createElement('a');
    x.className = 'share-btn share-x';
    x.target = '_blank';
    x.rel = 'noopener';
    x.href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
    x.textContent = 'Post on X';
    const cp = document.createElement('button');
    cp.className = 'share-btn share-copy';
    cp.textContent = 'Copy link';
    cp.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(areaUrl);
        cp.textContent = 'Copied!';
      } catch { cp.textContent = areaUrl; }
    });
    shareRow.append(wa, x, cp);
    backdrop.querySelector('#buy-success').style.display = 'block';
    Sound.chaChing();
    confettiBurst(90);
    refreshAll();
  }
}

/* ================= crop tool (with pixelated preview) ================= */

function makeCropTool(backdrop, rect) {
  const tool = {
    blob: null,
    img: null,
    zoom: 1,
    offX: 0,
    offY: 0,
    dragging: null,
  };
  const fileInput = backdrop.querySelector('#buy-file');
  const stage = backdrop.querySelector('#crop-stage');
  const canvas = backdrop.querySelector('#crop-canvas');
  const wrap = backdrop.querySelector('#crop-tool');
  const zoomInput = backdrop.querySelector('#crop-zoom');
  const hint = backdrop.querySelector('#crop-hint');
  const preview = backdrop.querySelector('#pixel-preview');
  const aspect = rect.w / rect.h;
  const MAX_OUT = 400;

  const stageH = Math.round(Math.min(240, 560 / aspect));
  stage.style.height = stageH + 'px';
  canvas.width = Math.round(stage.clientWidth * 2);
  canvas.height = Math.round(stage.clientHeight * 2);

  const drawCrop = () => {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10101f';
    ctx.fillRect(0, 0, W, H);
    if (!tool.img) return;
    const base = Math.max(W / tool.img.naturalWidth, H / tool.img.naturalHeight);
    const z = tool.zoom * base;
    const dw = tool.img.naturalWidth * z;
    const dh = tool.img.naturalHeight * z;
    const dx = (W - dw) / 2 + tool.offX * z;
    const dy = (H - dh) / 2 + tool.offY * z;
    ctx.drawImage(tool.img, dx, dy, dw, dh);
  };

  fileInput.addEventListener('change', () => {
    const f = fileInput.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast('Image must be under 5 MB.'); return; }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      tool.img = img;
      tool.zoom = 1;
      tool.offX = 0;
      tool.offY = 0;
      zoomInput.value = 100;
      wrap.style.display = 'block';
      drawCrop();
      exportCrop();
    };
    img.src = url;
  });

  zoomInput.addEventListener('input', () => {
    tool.zoom = Number(zoomInput.value) / 100;
    drawCrop();
    exportCrop();
  });

  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    tool.dragging = { x: e.clientX, y: e.clientY };
    stage.style.cursor = 'grabbing';
  });
  stage.addEventListener('pointermove', (e) => {
    if (!tool.dragging) return;
    const base = Math.max(canvas.width / tool.img.naturalWidth, canvas.height / tool.img.naturalHeight);
    tool.offX += (e.clientX - tool.dragging.x) * (2 / canvas.width) / base;
    tool.offY += (e.clientY - tool.dragging.y) * (2 / canvas.height) / base;
    tool.dragging = { x: e.clientX, y: e.clientY };
    drawCrop();
    exportCrop();
  });
  stage.addEventListener('pointerup', () => { tool.dragging = null; stage.style.cursor = 'grab'; });
  stage.addEventListener('pointercancel', () => { tool.dragging = null; stage.style.cursor = 'grab'; });

  function exportCrop() {
    if (!tool.img) return;
    const outW = Math.min(rect.w, MAX_OUT);
    const outH = Math.min(rect.h, MAX_OUT);
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d');
    const base = Math.max(outW / tool.img.naturalWidth, outH / tool.img.naturalHeight);
    const z = tool.zoom * base;
    const dw = tool.img.naturalWidth * z;
    const dh = tool.img.naturalHeight * z;
    const dx = (outW - dw) / 2 + tool.offX * z;
    const dy = (outH - dh) / 2 + tool.offY * z;
    octx.drawImage(tool.img, dx, dy, dw, dh);
    out.toBlob((b) => { tool.blob = b; }, 'image/png');
    // pixelated preview — exactly how the grid will show it (nearest-neighbour blocks)
    preview.width = outW;
    preview.height = outH;
    const pctx = preview.getContext('2d');
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(out, 0, 0);
  }

  return tool;
}

/* ================= area popup ================= */

function openAreaPopup(a) {
  const backdrop = document.createElement('div');
  backdrop.className = 'popup-backdrop';
  const founder = isFounder(a) ? '<span class="founder-badge">FOUNDER</span>' : '';
  const verified = a.social ? `<span class="verify-badge">✓ Verified</span>` : '';
  const clan = a.group_tag ? `<span class="clan-tag">${esc(a.group_tag)}</span>` : '';
  const listing = S.listed.get(a.id);
  const preview = a.content_removed
    ? 'Content removed by moderators'
    : a.kind === 'image' || a.kind === 'gif'
      ? `<img src="${esc(a.image_url)}" alt="Area content">`
      : `<span style="font-size:${a.kind === 'emoji' ? '34px' : '17px'}">${esc(areaContentText(a))}</span>`;
  backdrop.innerHTML = `
    <div class="popup" role="dialog" aria-modal="true">
      <div class="popup-head">
        <div>
          <h3>Area #${a.id}${founder}</h3>
          <div class="coords">(${a.x}, ${a.y}) · ${a.w} × ${a.h} px${a.kind === 'gif' ? ' · 🎞️ animated' : ''}</div>
        </div>
        <button class="popup-close" aria-label="Close">×</button>
      </div>
      <div class="popup-body">
        <div class="content-preview">${preview}</div>
        <div class="meta-row">
          <span>Owner: <b><a href="/user/${encodeURIComponent(a.owner_name)}">${esc(a.owner_name)}</a></b> ${verified}</span>
          <span>${(a.w * a.h).toLocaleString('en-IN')} pixels</span>
          <span>Bought: <b>${fmtINR(a.purchase_price)}</b></span>
        </div>
        ${clan ? `<div class="meta-row"><span>Clan: ${clan}</span></div>` : ''}
        ${a.social ? `<div class="meta-row"><span>${a.social.startsWith('http') ? `<a href="${esc(a.social)}" target="_blank" rel="noopener noreferrer">${esc(a.social)}</a>` : `<a href="https://x.com/${encodeURIComponent(a.social.replace(/^@/, ''))}" target="_blank" rel="noopener noreferrer">${esc(a.social)}</a>`}</span></div>` : ''}
        ${listing ? `<div class="on-sale-box">🟡 <b>ON SALE</b> — ${fmtINR(listing.price)} by ${esc(listing.seller)} <a class="btn btn-sm btn-gold" href="/marketplace.html">Buy it now →</a></div>` : ''}
        <div class="popup-actions">
          ${a.link && !a.content_removed ? `<a class="btn btn-sm" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">Visit their link ↗</a>` : ''}
          <a class="btn btn-sm" href="/area/${a.id}">Permanent page ↗</a>
          <button class="btn btn-sm btn-outline" id="popup-flag">Flag content</button>
        </div>
        <div id="popup-flag-form" style="display:none;margin-top:14px">
          <div class="field">
            <label for="flag-reason">Why should this be reviewed?</label>
            <textarea id="flag-reason" maxlength="200" placeholder="Describe the issue…"></textarea>
          </div>
          <button class="btn btn-sm btn-danger" id="flag-submit">Submit flag</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(backdrop);

  backdrop.querySelector('.popup-close').addEventListener('click', () => backdrop.remove());
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

  const flagBtn = backdrop.querySelector('#popup-flag');
  flagBtn.addEventListener('click', () => {
    backdrop.querySelector('#popup-flag-form').style.display = 'block';
    flagBtn.style.display = 'none';
  });
  backdrop.querySelector('#flag-submit').addEventListener('click', async () => {
    const reason = backdrop.querySelector('#flag-reason').value.trim();
    if (!reason) return toast('Please describe the issue.');
    try {
      await fetchJSON(`/api/areas/${a.id}/flag`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) });
      toast('Flagged for review. Thank you.');
      backdrop.remove();
    } catch (err) {
      toast(err.message);
    }
  });
}

/* ================= live drawer ================= */

function setupDrawer() {
  const openBtn = document.getElementById('btn-live');
  const drawer = document.getElementById('live-drawer');
  const closeBtn = document.getElementById('drawer-close');
  if (!openBtn || !drawer) return;
  openBtn.addEventListener('click', () => {
    drawer.classList.add('open');
    refreshFeed();
  });
  closeBtn.addEventListener('click', () => drawer.classList.remove('open'));
  drawer.addEventListener('click', (e) => { if (e.target === drawer) drawer.classList.remove('open'); });
}

/* ================= boot ================= */

async function boot() {
  S.info = await fetchJSON('/api/canvas-info');
  setupCanvas();
  setMode('explore');
  await refreshAll();
  setupTimeMachine();
  setupDrawer();
  requestAnimationFrame(gifLoop);
  setInterval(refreshAll, 15000);

  document.getElementById('btn-buy').addEventListener('click', () => setMode(S.mode === 'buy' ? 'explore' : 'buy'));
  const navBuy = document.getElementById('nav-buy');
  navBuy.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('canvas').scrollIntoView({ behavior: 'smooth' });
    setMode('buy');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setMode('explore');
  });
}

boot().catch((err) => {
  console.error(err);
  document.querySelector('.canvas-frame').innerHTML = '<p style="padding:20px;text-align:center;color:#dc2626;font-weight:700">Could not load the canvas. Is the server running?</p>';
});