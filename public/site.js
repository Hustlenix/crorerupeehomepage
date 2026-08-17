'use strict';

const fmtINR = (n) => '₹' + Math.round(Number(n)).toLocaleString('en-IN');

async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

let toastTimer = null;
function toast(msg, ms = 3500) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* ---------- sound ---------- */
const Sound = {
  muted: localStorage.getItem('crp-muted') === '1',
  ctx: null,
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  chaChing() {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1318.5, t);         // E6
    osc.frequency.setValueAtTime(1760, t + 0.09);    // A6
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.55);
    const noise = this.ctx.createBufferSource();
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.15, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    noise.buffer = buf;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.06;
    noise.connect(ng).connect(this.ctx.destination);
    noise.start(t + 0.02);
  },
  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('crp-muted', this.muted ? '1' : '0');
    return this.muted;
  },
};

/* ---------- confetti ---------- */
function confettiBurst(count = 80) {
  const colors = ['#ff9933', '#138808', '#ffd700', '#4f46e5', '#ec4899', '#06b6d4', '#22c55e'];
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = 1.6 + Math.random() * 1.6 + 's';
    p.style.animationDelay = Math.random() * 0.35 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    frag.appendChild(p);
  }
  document.body.appendChild(frag);
  setTimeout(() => frag.remove(), 4200);
}

/* ---------- ticker ---------- */
async function initTicker() {
  const inner = document.getElementById('ticker-inner');
  if (!inner) return;
  const build = (items) => {
    const half = items.map((t) => `<span>${t}</span>`).join('');
    inner.innerHTML = half + half;
  };
  const fetchItems = async () => {
    try {
      const feed = await fetchJSON('/api/feed?limit=14');
      const items = feed.map((e) => {
        const amt = e.type === 'listed' ? fmtINR(e.amount) : fmtINR(e.amount);
        if (e.type === 'purchase') return `🚀 ${esc(e.actor_name)} claimed ${e.w}×${e.h} px for ${amt}`;
        if (e.type === 'edit') return `✏️ ${esc(e.actor_name)} updated their area (${amt})`;
        if (e.type === 'resale') return `🔄 ${esc(e.actor_name)} bought pixels from the marketplace for ${amt}`;
        if (e.type === 'listed') return `🏷️ ${esc(e.seller_name)} listed ${e.w}×${e.h} px for ${amt}`;
        return `📣 ${esc(e.actor_name || 'someone')} did something`;
      });
      build(items.length ? items : ['✨ The canvas is fresh and empty — be the first to claim pixels!']);
    } catch { /* keep old */ }
  };
  await fetchItems();
  setInterval(fetchItems, 20000);
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function areaContentText(a) {
  if (a.content_removed) return 'Content removed by moderators';
  if (a.kind === 'text') return a.text_content;
  if (a.kind === 'emoji') return a.emoji;
  if (a.kind === 'image') return '🖼️ Image';
  if (a.kind === 'gif') return '🎞️ Animated GIF';
  return 'Colored area';
}

function areaSwatchStyle(a) {
  if (a.content_removed) return '#94a3b8';
  if (a.kind === 'color') return a.color || '#94a3b8';
  return '#d6d6e4';
}

document.addEventListener('DOMContentLoaded', initTicker);