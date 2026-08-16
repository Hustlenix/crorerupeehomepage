'use strict';

const loginBox = document.getElementById('login-box');
const panel = document.getElementById('admin-panel');
const flagList = document.getElementById('flag-list');
const errEl = document.getElementById('admin-error');
const keyInput = document.getElementById('admin-key');

const savedKey = sessionStorage.getItem('crp-admin-key');
if (savedKey) { keyInput.value = savedKey; unlock(savedKey); }

document.getElementById('admin-login').addEventListener('click', () => {
  const key = keyInput.value.trim();
  if (!key) return;
  unlock(key);
});
keyInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.getElementById('admin-login').click(); });

async function unlock(key) {
  errEl.classList.remove('show');
  try {
    const flags = await fetchJSON('/api/admin/flags', { headers: { 'x-admin-key': key } });
    sessionStorage.setItem('crp-admin-key', key);
    loginBox.style.display = 'none';
    panel.style.display = 'block';
    renderFlags(flags, key);
  } catch (err) {
    errEl.textContent = 'Wrong key or server unreachable.';
    errEl.classList.add('show');
  }
}

function renderFlags(flags, key) {
  if (!flags.length) {
    flagList.innerHTML = '<p style="color:var(--text-soft);font-weight:600">No flags right now. The monument is peaceful.</p>';
    return;
  }
  flagList.innerHTML = flags.map((f) => `
    <div class="flag-card">
      <div class="flag-head">
        <span>Area #${f.area_id} · ${f.owner_name}${f.content_removed ? ' · <span style="color:var(--text-soft)">content removed</span>' : ''}</span>
        <span class="flag-count">${f.flag_count} flag${f.flag_count === 1 ? '' : 's'}</span>
      </div>
      <div class="flag-reason">“${esc(f.reason)}”</div>
      <div class="flag-meta">Flagged ${timeAgo(f.created_at)} · (${f.x}, ${f.y}) ${f.w}×${f.h} px · ${f.kind}${f.link ? ' · link: ' + esc(f.link) : ''}</div>
      <div class="popup-actions">
        ${f.content_removed ? '' : `<button class="btn btn-sm btn-danger" data-act="remove" data-id="${f.area_id}">Remove content</button>`}
        <button class="btn btn-sm btn-outline" data-act="restore" data-id="${f.area_id}">Restore as neutral tile</button>
        <a class="btn btn-sm" href="/area/${f.area_id}" target="_blank" rel="noopener">View page ↗</a>
      </div>
    </div>`).join('');

  flagList.querySelectorAll('button[data-act]').forEach((b) => {
    b.addEventListener('click', async () => {
      const act = b.dataset.act;
      const id = b.dataset.id;
      try {
        const res = await fetchJSON(`/api/admin/areas/${id}/${act === 'remove' ? 'remove-content' : 'restore'}`, {
          method: 'POST',
          headers: { 'x-admin-key': key },
        });
        toast(res.message);
        const flags = await fetchJSON('/api/admin/flags', { headers: { 'x-admin-key': key } });
        renderFlags(flags, key);
      } catch (err) {
        toast(err.message);
      }
    });
  });
}

function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}