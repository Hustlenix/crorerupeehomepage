'use strict';

const tbody = document.getElementById('rows');
const countEl = document.getElementById('count');
const search = document.getElementById('search');
let all = [];

function rowHtml(a) {
  const swatch = a.content_removed
    ? '<span class="ledger-swatch" style="background:#94a3b8"></span>'
    : a.kind === 'emoji'
      ? `<span class="ledger-swatch">${esc(a.emoji)}</span>`
      : a.kind === 'color'
        ? `<span class="ledger-swatch" style="background:${esc(a.color || '#94a3b8')}"></span>`
        : `<span class="ledger-swatch" style="background:#d6d6e4">${a.kind === 'image' ? '🖼️' : ''}</span>`;
  const content = a.content_removed ? '<i style="color:var(--text-soft)">removed</i>' : a.kind === 'text' ? esc(a.text_content) : a.kind === 'emoji' ? esc(a.emoji) : a.kind === 'image' ? 'Image' : 'Color';
  const date = new Date(a.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return `<tr>
    <td><b><a href="/area/${a.id}">#${a.id}</a></b></td>
    <td><a href="/user/${encodeURIComponent(a.owner_name)}">${esc(a.owner_name)}</a>${a.id <= 100 ? ' <span class="founder-badge">F</span>' : ''}</td>
    <td>(${a.x}, ${a.y})</td>
    <td>${a.w} × ${a.h}</td>
    <td>${(a.w * a.h).toLocaleString('en-IN')}</td>
    <td>${swatch}${content}</td>
    <td>${fmtINR(a.purchase_price)}</td>
    <td>${date}</td>
  </tr>`;
}

function render() {
  const q = search.value.trim().toLowerCase();
  const rows = q
    ? all.filter((a) => a.owner_name.toLowerCase().includes(q) || String(a.id) === q.replace(/^#/, ''))
    : all;
  countEl.textContent = `${rows.length} of ${all.length} areas`;
  tbody.innerHTML = rows.length ? rows.map(rowHtml).join('') : `<tr><td colspan="8" style="text-align:center;color:var(--text-soft);font-weight:600">Nothing matches “${esc(q)}”.</td></tr>`;
}

search.addEventListener('input', render);

async function load() {
  try {
    all = await fetchJSON('/api/areas');
    render();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--danger);font-weight:700">${esc(err.message)}</td></tr>`;
  }
}

load();