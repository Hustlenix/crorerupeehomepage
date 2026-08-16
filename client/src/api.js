async function request(url, options = {}) {
  const res = await fetch(url, options);
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

export const api = {
  getAreas: () => request('/api/areas'),
  getStats: () => request('/api/stats'),
  getFeed: (limit = 50) => request(`/api/feed?limit=${limit}`),
  getMarketplace: () => request('/api/marketplace'),
  getArea: (id) => request(`/api/areas/${id}`),
  purchase: (payload) => {
    if (payload.kind === 'image') {
      const fd = new FormData();
      for (const [k, v] of Object.entries(payload)) if (v !== undefined && v !== null && v !== '') fd.append(k, v);
      return request('/api/purchase', { method: 'POST', body: fd });
    }
    return request('/api/purchase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  edit: (id, payload) => {
    if (payload.kind === 'image') {
      const fd = new FormData();
      for (const [k, v] of Object.entries(payload)) if (v !== undefined && v !== null && v !== '') fd.append(k, v);
      return request(`/api/areas/${id}/edit`, { method: 'POST', body: fd });
    }
    return request(`/api/areas/${id}/edit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
  flag: (id, reason) => request(`/api/areas/${id}/flag`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  }),
  listForResale: (id, ownerName, contact, price) => request(`/api/areas/${id}/list`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerName, contact, price }),
  }),
  buyListing: (listingId, buyerName, contact) => request(`/api/marketplace/${listingId}/buy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buyerName, contact }),
  }),
  adminFlags: (key) => request('/api/admin/flags', { headers: { 'x-admin-key': key } }),
  adminRemoveContent: (id, key) => request(`/api/admin/areas/${id}/remove-content`, {
    method: 'POST',
    headers: { 'x-admin-key': key },
  }),
};

export const fmtINR = (n) => '\u20B9' + Math.round(n).toLocaleString('en-IN');