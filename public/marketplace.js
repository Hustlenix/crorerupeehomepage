'use strict';

const grid = document.getElementById('market-grid');
let activeListing = null;

function thumbHtml(l) {
  if (l.content_removed) {
    return `<div class="thumb-fill" style="background:#94a3b8"></div>`;
  }
  if (l.kind === 'image') {
    return `<div class="thumb-fill" style="background:#d6d6e4"><img src="${esc(l.image_url)}" alt="Listed area image" loading="lazy"></div>`;
  }
  if (l.kind === 'emoji') {
    return `<div class="thumb-fill" style="background:#d6d6e4"><span style="font-size:44px">${esc(l.emoji)}</span></div>`;
  }
  if (l.kind === 'text') {
    return `<div class="thumb-fill" style="background:${esc(l.color || '#3b82f6')}"><span class="t">${esc(l.text_content)}</span></div>`;
  }
  return `<div class="thumb-fill" style="background:${esc(l.color || '#3b82f6')}"></div>`;
}

async function load() {
  try {
    const listings = await fetchJSON('/api/marketplace');
    if (!listings.length) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;background:var(--card);border:1px dashed var(--line);border-radius:var(--radius);padding:48px 24px;text-align:center">
          <p style="font-size:40px;margin-bottom:12px">🛒</p>
          <h2 style="font-family:var(--pixel-font);font-size:14px;margin-bottom:10px">Nothing on sale yet</h2>
          <p style="color:var(--text-soft);font-weight:600">Own pixels and flip them for a profit. The first seller defines the market — that could be you.</p>
          <p style="margin-top:16px"><a class="btn btn-primary" href="/">Claim pixels on the canvas →</a></p>
        </div>`;
      return;
    }
    grid.innerHTML = listings.map((l) => `
      <div class="market-card">
        <div class="market-thumb">${thumbHtml(l)}</div>
        <div class="market-body">
          <div class="mk-title">${esc(areaContentText(l))}</div>
          <div class="mk-meta">Sold by <b>${esc(l.seller_name)}</b> · (${l.x}, ${l.y}) · ${l.w}×${l.h} px</div>
          <div class="mk-price">${fmtINR(l.price)}</div>
          <button class="btn btn-primary" data-listing="${l.listing_id}">Buy these pixels</button>
        </div>
      </div>`).join('');
    grid.querySelectorAll('button[data-listing]').forEach((b) => b.addEventListener('click', () => openBuy(listings.find((l) => l.listing_id === Number(b.dataset.listing)))));
  } catch (err) {
    grid.innerHTML = `<p style="color:var(--danger);font-weight:700">${esc(err.message)}</p>`;
  }
}

/* ---------- buy modal ---------- */

const backdrop = document.getElementById('buy-backdrop');
const errEl = document.getElementById('mk-error');
const showErr = (m) => { errEl.textContent = m; errEl.classList.add('show'); };
const clearErr = () => errEl.classList.remove('show');

function openBuy(l) {
  activeListing = l;
  clearErr();
  document.getElementById('mk-title').textContent = `${l.w}×${l.h} pixels at (${l.x}, ${l.y})`;
  document.getElementById('mk-coords').textContent = `Area #${l.area_id} · sold by ${l.seller_name}`;
  document.getElementById('mk-info').textContent = `You pay ${fmtINR(l.price)}`;
  document.getElementById('mk-price').textContent = fmtINR(l.price);
  document.getElementById('mk-upi-amount').textContent = fmtINR(l.price);
  document.getElementById('mk-upi').style.display = 'none';
  document.getElementById('mk-success').style.display = 'none';
  document.getElementById('mk-foot').style.display = 'flex';
  document.getElementById('mk-next').style.display = '';
  document.getElementById('mk-name').value = '';
  document.getElementById('mk-contact').value = '';
  backdrop.style.display = 'grid';
}

document.getElementById('mk-close').addEventListener('click', () => { backdrop.style.display = 'none'; });
document.getElementById('mk-cancel').addEventListener('click', () => { backdrop.style.display = 'none'; });
backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.style.display = 'none'; });

document.getElementById('mk-next').addEventListener('click', () => {
  clearErr();
  const name = document.getElementById('mk-name').value.trim();
  const contact = document.getElementById('mk-contact').value.trim();
  if (name.length < 2 || name.length > 40) return showErr('Display name must be 2-40 characters.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) && !/^[0-9+\-\s]{8,15}$/.test(contact)) return showErr('Enter a valid email or phone number.');
  document.getElementById('mk-upi').style.display = 'block';
  document.getElementById('mk-next').style.display = 'none';
  document.getElementById('mk-cancel').textContent = 'Back';
  document.getElementById('mk-cancel').onclick = () => backdrop.style.display = 'none';
});

document.getElementById('mk-pay').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = 'Processing demo payment…';
  try {
    await new Promise((r) => setTimeout(r, 1200));
    const res = await fetchJSON(`/api/marketplace/${activeListing.listing_id}/buy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyerName: document.getElementById('mk-name').value.trim(), contact: document.getElementById('mk-contact').value.trim() }),
    });
    const { split } = res;
    document.getElementById('mk-upi').style.display = 'none';
    document.getElementById('mk-foot').style.display = 'none';
    document.getElementById('mk-success-msg').innerHTML =
      `${fmtINR(activeListing.price)} paid. Seller keeps <b>${fmtINR(split.sellerShare)}</b>, platform fee <b>${fmtINR(split.platformFee)}</b>.<br><br>Your area is live — check the <a href="/area/${activeListing.area_id}">permanent page</a>.`;
    document.getElementById('mk-success').style.display = 'block';
    Sound.chaChing();
    confettiBurst(70);
    gtag('event', 'marketplace_purchase', { currency: 'INR', value: activeListing.price });
    load();
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Pay · Demo';
    document.getElementById('mk-upi').style.display = 'none';
    document.getElementById('mk-next').style.display = '';
    showErr(err.message || 'Purchase failed. Try again.');
  }
});

load();