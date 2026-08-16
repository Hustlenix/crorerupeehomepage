import { useEffect, useState } from 'react';
import { api, fmtINR } from '../api';

export default function Marketplace({ _canvasInfo }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [buying, setBuying] = useState(null);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [msg, setMsg] = useState(null);

  const load = () => api.getMarketplace().then(setItems).catch((e) => setError(e.message)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const buy = async (item) => {
    setError(null); setMsg(null);
    try {
      const res = await api.buyListing(item.listing_id, name, contact);
      setMsg(res.message);
      setBuying(null); setName(''); setContact('');
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const renderArea = (it) => {
    const style = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' };
    if (it.content_removed) return <div style={{ ...style, background: '#1a1e28' }} />;
    if (it.kind === 'image' && it.image_url) return <img src={it.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
    if (it.kind === 'emoji' && it.emoji) return <div style={{ ...style, background: '#141824', fontSize: 'clamp(12px, 3vw, 28px)' }}>{it.emoji}</div>;
    if (it.kind === 'text' && it.text_content) return <div style={{ ...style, background: '#141824', color: '#e8ecf4', fontWeight: 600, textAlign: 'center', padding: 4, fontSize: 'clamp(6px, 1.2vw, 13px)' }}>{it.text_content}</div>;
    return <div style={{ ...style, background: it.color || '#3b82f6' }} />;
  };

  if (loading) return <div className="page-muted">Loading marketplace...</div>;
  if (error && !items.length) return <div className="error-box">{error}</div>;

  return (
    <div className="marketplace-page">
      <h1 className="page-title">Resale Marketplace</h1>
      <p className="page-sub">Owners list their areas at any price. On sale, the seller keeps 75% and the platform takes 25%. All transfers are public.</p>
      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      {items.length === 0 ? (
        <div className="page-muted">No areas listed for resale yet. When an owner lists an area, it appears here.</div>
      ) : (
        <div className="mk-grid">
          {items.map((it) => (
            <div className="mk-card" key={it.listing_id}>
              <div className="mk-canvas">{renderArea(it)}</div>
              <div className="mk-info">
                <div className="mk-price">{fmtINR(it.price)}</div>
                <div className="mk-meta">{it.w} × {it.h} px &middot; {it.pixels.toLocaleString('en-IN')} px</div>
                <div className="mk-meta">Listed by {it.seller_name}</div>
                {buying === it.listing_id ? (
                  <div className="mk-buy-form">
                    <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
                    <input placeholder="Email or phone" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={60} />
                    <button className="btn primary" onClick={() => buy(it)}>Confirm demo buy</button>
                  </div>
                ) : (
                  <button className="btn primary" onClick={() => setBuying(it.listing_id)}>Buy now</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}