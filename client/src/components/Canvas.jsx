import { useCallback, useEffect, useRef, useState } from 'react';
import { fmtINR } from '../api';

const EMOJI_FONT = '"Segoe UI Emoji", "Noto Color Emoji", "Apple Color Emoji", sans-serif';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export default function Canvas({ areas, canvasInfo, onBuy, onAreaClick, listedAreaIds }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef({ scale: 0.25, ox: 0, oy: 0 }); // CSS px per canvas px, offset of canvas origin in css px
  const modeRef = useRef('select'); // select | pan
  const dragRef = useRef(null);
  const hoverRef = useRef(null);
  const imgCache = useRef(new Map());
  const [ui, setUi] = useState({ tooltip: null, selection: null, mode: 'select' });
  const uiRef = useRef(ui);
  uiRef.current = ui;

  const toCanvas = useCallback((clientX, clientY) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - rect.left - v.ox) / v.scale, y: (clientY - rect.top - v.oy) / v.scale };
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
    if (canvas.width !== cssW * dpr) { canvas.width = cssW * dpr; canvas.height = cssH * dpr; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = viewRef.current;

    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, cssW, cssH);

    ctx.beginPath();
    ctx.rect(Math.max(0, v.ox), Math.max(0, v.oy), canvasInfo.width * v.scale, canvasInfo.height * v.scale);
    ctx.clip();

    // background grid (10px blocks, 100px majors)
    const s = v.scale;
    const x0 = Math.max(0, -v.ox / s), y0 = Math.max(0, -v.oy / s);
    const x1 = Math.min(canvasInfo.width, (cssW - v.ox) / s), y1 = Math.min(canvasInfo.height, (cssH - v.oy) / s);
    ctx.lineWidth = 1 / s;
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    if (s >= 0.18) {
      ctx.beginPath();
      for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) { ctx.moveTo(x * s + v.ox, Math.max(0, v.oy)); ctx.lineTo(x * s + v.ox, Math.min(cssH, canvasInfo.height * s + v.oy)); }
      for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) { ctx.moveTo(Math.max(0, v.ox), y * s + v.oy); ctx.lineTo(Math.min(cssW, canvasInfo.width * s + v.ox), y * s + v.oy); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    for (let x = Math.ceil(x0 / 100) * 100; x <= x1; x += 100) { ctx.moveTo(x * s + v.ox, Math.max(0, v.oy)); ctx.lineTo(x * s + v.ox, Math.min(cssH, canvasInfo.height * s + v.oy)); }
    for (let y = Math.ceil(y0 / 100) * 100; y <= y1; y += 100) { ctx.moveTo(Math.max(0, v.ox), y * s + v.oy); ctx.lineTo(Math.min(cssW, canvasInfo.width * s + v.ox), y * s + v.oy); }
    ctx.stroke();
    // border
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(v.ox, v.oy, canvasInfo.width * s, canvasInfo.height * s);

    // owned areas
    const visible = areas.filter((a) => a.x < x1 && a.x + a.w > x0 && a.y < y1 && a.y + a.h > y0);
    for (const a of visible) {
      const px = a.x * s + v.ox, py = a.y * s + v.oy, pw = a.w * s, ph = a.h * s;
      const isHover = hoverRef.current && hoverRef.current.id === a.id;
      const isListed = listedAreaIds.has(a.id);

      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();

      if (a.content_removed) {
        ctx.fillStyle = '#1a1e28';
        ctx.fillRect(px, py, pw, ph);
      } else if (a.kind === 'image' && a.image_url) {
        let img = imgCache.current.get(a.image_url);
        if (!img) {
          img = new Image();
          img.onload = () => draw();
          img.src = a.image_url;
          imgCache.current.set(a.image_url, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          const ir = img.naturalWidth / img.naturalHeight, rr = pw / ph;
          let dw, dh, dx, dy;
          if (ir > rr) { dh = ph; dw = ph * ir; dx = px - (dw - pw) / 2; dy = py; }
          else { dw = pw; dh = pw / ir; dx = px; dy = py - (dh - ph) / 2; }
          ctx.drawImage(img, dx, dy, dw, dh);
        } else {
          ctx.fillStyle = '#232838';
          ctx.fillRect(px, py, pw, ph);
        }
      } else if (a.kind === 'emoji' && a.emoji) {
        ctx.fillStyle = '#141824';
        ctx.fillRect(px, py, pw, ph);
        ctx.font = `${Math.max(6, ph * 0.75)}px ${EMOJI_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(a.emoji, px + pw / 2, py + ph / 2);
      } else if (a.kind === 'text' && a.text_content) {
        ctx.fillStyle = '#141824';
        ctx.fillRect(px, py, pw, ph);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        let fs = Math.min(ph * 0.24, pw * 0.22);
        ctx.font = `600 ${Math.max(5, fs)}px system-ui, sans-serif`;
        while (ctx.measureText(a.text_content).width > pw * 0.92 && fs > 5) {
          fs -= 1;
          ctx.font = `600 ${Math.max(5, fs)}px system-ui, sans-serif`;
        }
        ctx.fillStyle = '#e8ecf4';
        ctx.fillText(a.text_content, px + pw / 2, py + ph / 2);
      } else {
        ctx.fillStyle = a.color || '#3b82f6';
        ctx.fillRect(px, py, pw, ph);
      }
      ctx.restore();

      ctx.strokeStyle = isListed ? 'rgba(250,204,21,0.85)' : 'rgba(0,0,0,0.55)';
      ctx.lineWidth = isListed ? Math.max(1.5, 2 / s) : Math.max(0.75, 1 / s);
      ctx.strokeRect(px + ctx.lineWidth / 2, py + ctx.lineWidth / 2, pw - ctx.lineWidth, ph - ctx.lineWidth);
      if (isHover) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, 2.5 / s);
        ctx.strokeRect(px + ctx.lineWidth / 2, py + ctx.lineWidth / 2, pw - ctx.lineWidth, ph - ctx.lineWidth);
      }
    }

    // selection
    const sel = dragRef.current;
    if (sel && modeRef.current === 'select' && !sel.pan) {
      const sx = Math.min(sel.x0, sel.x1), sy = Math.min(sel.y0, sel.y1);
      const ex = Math.max(sel.x0, sel.x1), ey = Math.max(sel.y0, sel.y1);
      const px = sx * s + v.ox, py = sy * s + v.oy, pw = (ex - sx) * s, ph = (ey - sy) * s;
      ctx.fillStyle = 'rgba(59,130,246,0.18)';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 0.75, py + 0.75, pw - 1.5, ph - 1.5);
    }
  }, [areas, canvasInfo, listedAreaIds]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const v = viewRef.current;
      const factor = Math.pow(1.0015, -e.deltaY);
      const ns = clamp(v.scale * factor, 0.02, 10);
      const cx = (mx - v.ox) / v.scale, cy = (my - v.oy) / v.scale;
      v.scale = ns;
      v.ox = mx - cx * ns;
      v.oy = my - cy * ns;
      draw();
    };

    const hitTest = (clientX, clientY) => {
      const p = toCanvas(clientX, clientY);
      const inside = p.x >= 0 && p.y >= 0 && p.x <= canvasInfo.width && p.y <= canvasInfo.height;
      let hit = null;
      if (inside) {
        for (const a of areas) {
          if (p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h) hit = a;
        }
      }
      return { p, inside, hit };
    };

    const onMouseMove = (e) => {
      const { inside, hit } = hitTest(e.clientX, e.clientY);
      const d = dragRef.current;
      if (d && d.pan) {
        const v = viewRef.current;
        v.ox += e.clientX - d.px;
        v.oy += e.clientY - d.py;
        d.px = e.clientX; d.py = e.clientY;
        draw();
        return;
      }
      if (d && modeRef.current === 'select') {
        const v = viewRef.current;
        const cx = (e.clientX - el.getBoundingClientRect().left - v.ox) / v.scale;
        const cy = (e.clientY - el.getBoundingClientRect().top - v.oy) / v.scale;
        d.x1 = clamp(cx, 0, canvasInfo.width);
        d.y1 = clamp(cy, 0, canvasInfo.height);
        const sx = Math.min(d.x0, d.x1), sy = Math.min(d.y0, d.y1);
        const ex = Math.max(d.x0, d.x1), ey = Math.max(d.y0, d.y1);
        setUi((u) => ({ ...u, selection: { x: Math.round(sx), y: Math.round(sy), w: Math.round(ex - sx), h: Math.round(ey - sy) } }));
        draw();
        return;
      }
      hoverRef.current = hit;
      if (hit) {
        const listing = hit.listing;
        setUi((u) => ({
          ...u,
          tooltip: {
            x: e.clientX, y: e.clientY,
            name: hit.owner_name, size: `${hit.w}\u00d7${hit.h}`, listed: !!listing, price: listing ? listing.price : null,
          },
        }));
      } else {
        setUi((u) => ({ ...u, tooltip: null }));
      }
      if (!inside) return;
      draw();
    };

    const onMouseDown = (e) => {
      if (e.button === 1) { e.preventDefault(); return; }
      const { p, inside, hit } = hitTest(e.clientX, e.clientY);
      if (modeRef.current === 'pan' || e.button === 2 || e.button === 1) {
        dragRef.current = { pan: true, px: e.clientX, py: e.clientY };
        return;
      }
      if (hit) {
        onAreaClick(hit);
        return;
      }
      if (inside) {
        dragRef.current = { pan: false, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      }
    };

    const onMouseUp = () => {
      const d = dragRef.current;
      dragRef.current = null;
      if (d && !d.pan && modeRef.current === 'select') {
        const sx = Math.min(d.x0, d.x1), sy = Math.min(d.y0, d.y1);
        const ex = Math.max(d.x0, d.x1), ey = Math.max(d.y0, d.y1);
        const w = ex - sx, h = ey - sy;
        setUi((u) => ({ ...u, selection: null }));
        if (w >= canvasInfo.minSelect && h >= canvasInfo.minSelect) {
          onBuy({ x: Math.round(sx), y: Math.round(sy), w: Math.round(w), h: Math.round(h) });
        }
      }
      draw();
    };

    const onMouseLeave = () => {
      dragRef.current = null;
      hoverRef.current = null;
      setUi((u) => ({ ...u, tooltip: null, selection: null }));
      draw();
    };

    const onContextMenu = (e) => e.preventDefault();

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('mousemove', onMouseMove);
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    el.addEventListener('mouseleave', onMouseLeave);
    el.addEventListener('contextmenu', onContextMenu);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('mousemove', onMouseMove);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      el.removeEventListener('mouseleave', onMouseLeave);
      el.removeEventListener('contextmenu', onContextMenu);
    };
  }, [areas, canvasInfo, onBuy, onAreaClick, draw, toCanvas]);

  useEffect(() => {
    const v = viewRef.current;
    v.scale = clamp(v.scale, 0.02, 10);
    draw();
  }, [draw]);

  const mode = ui.mode;
  const sel = ui.selection;
  const price = sel ? Math.round(sel.w * sel.h * canvasInfo.pixelPrice) : 0;

  return (
    <div className="canvas-wrap" ref={containerRef}>
      <canvas ref={canvasRef} className={`canvas-el ${mode === 'pan' ? 'cursor-grab' : 'cursor-crosshair'}`} />
      <div className="canvas-toolbar">
        <button className={`tb-btn ${mode === 'select' ? 'active' : ''}`} onClick={() => setUi((u) => ({ ...u, mode: 'select' }))}>Select</button>
        <button className={`tb-btn ${mode === 'pan' ? 'active' : ''}`} onClick={() => setUi((u) => ({ ...u, mode: 'pan' }))}>Pan</button>
        <button className="tb-btn" onClick={() => { viewRef.current = { scale: 0.25, ox: 0, oy: 0 }; draw(); }}>Reset</button>
      </div>
      {mode === 'select' && (
        <div className="canvas-hint">Drag on empty space to select an area (min {canvasInfo.minSelect}×{canvasInfo.minSelect}). Click an owned area to view it. Scroll to zoom.</div>
      )}
      {sel && sel.w >= canvasInfo.minSelect && sel.h >= canvasInfo.minSelect && (
        <div className="selection-readout">
          <strong>{sel.w} × {sel.h}</strong> = {(sel.w * sel.h) > 100000 ? ((sel.w * sel.h) / 100000).toFixed(2) + ' lakh' : (sel.w * sel.h).toLocaleString('en-IN')} px &middot; {fmtINR(price)}
        </div>
      )}
      {ui.tooltip && (
        <div className="tooltip" style={{ left: ui.tooltip.x + 14, top: ui.tooltip.y + 14 }}>
          <strong>{ui.tooltip.name}</strong>
          <div>{ui.tooltip.size} px</div>
          {ui.tooltip.listed && <div className="tooltip-listed">For sale &middot; {fmtINR(ui.tooltip.price)}</div>}
        </div>
      )}
    </div>
  );
}