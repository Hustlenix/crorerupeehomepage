import { useEffect, useState } from 'react';
import { api, fmtINR } from '../api';

const EMOJIS = ['\u{1F525}', '\u{1F680}', '\u{1F3C6}', '\u{1F9E1}', '\u{1F49B}', '\u{1F3B5}', '\u{1F389}', '\u{1F4A1}', '\u{1F6A9}', '\u{1F1EE}\u{1F1F3}', '\u{1F96D}', '\u{1F9C1}', '\u2615', '\u{1F3CF}', '\u{1F6FA}', '\u{1F682}', '\u{1F3EF}', '\u{1F33F}'];

export default function AreaModal({ area, canvasInfo, onClose, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [tab, setTab] = useState('view');
  const [ownerName, setOwnerName] = useState('');
  const [contact, setContact] = useState('');
  const [kind, setKind] = useState(area.kind === 'image' ? 'color' : area.kind);
  const [color, setColor] = useState(area.color || '#3b82f6');
  const [emoji, setEmoji] = useState(area.emoji || EMOJIS[0]);
  const [text, setText] = useState(area.text_content || '');
  const [link, setLink] = useState(area.link || '');
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [listPrice, setListPrice] = useState('');
  const [buyName, setBuyName] = useState('');
  const [buyContact, setBuyContact] = useState('');
  const [flagReason, setFlagReason] = useState('');
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getArea(area.id).then((d) => setDetail(d)).catch(() => setDetail({ area, listing: null }));
  }, [area, area.id]);

  const editCost = area.pixels * canvasInfo.editFeePerPixel;

  const run = async (fn, successMsg) => {
    setError(null); setMsg(null); setBusy(true);
    try {
      const res = await fn();
      setMsg(successMsg || res.message);
      onChanged(res.area || area);
      const d = await api.getArea(area.id).catch(() => null);
      if (d) setDetail(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onImage = (f) => {
    setImage(f);
    if (f) { const r = new FileReader(); r.onload = () => setPreview(r.result); r.readAsDataURL(f); }
    else setPreview(null);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {detail && (
          <>
            <h2>{detail.area.owner_name}'s area</h2>
            <div className="rect-summary">
              <strong>{detail.area.w} × {detail.area.h}</strong> &middot; {detail.area.pixels.toLocaleString('en-IN')} px
              {detail.listing && <span className="listed-badge">For sale · {fmtINR(detail.listing.price)}</span>}
            </div>

            <div className="modal-tabs">
              {[['view', 'View'], ['edit', 'Edit'], ['resale', 'Resale'], ['flag', 'Flag']].map(([k, label]) => (
                <button key={k} className={`kind-tab ${tab === k ? 'active' : ''}`} onClick={() => { setTab(k); setError(null); setMsg(null); }}>{label}</button>
              ))}
            </div>

            {tab === 'view' && (
              <div className="view-tab">
                {detail.area.link && <p><a href={detail.area.link} target="_blank" rel="noreferrer">Visit linked site ↗</a></p>}
                {detail.area.kind === 'image' && detail.area.image_url && !detail.area.content_removed && (
                  <img className="modal-img" src={detail.area.image_url} alt="area content" />
                )}
                {detail.area.content_removed && <p className="muted">Content was removed by moderation. Ownership record preserved.</p>}
                {detail.listing && (
                  <div className="buy-listing">
                    <p>This area is listed for resale at <strong>{fmtINR(detail.listing.price)}</strong> by {detail.listing.seller_name}.</p>
                    <div className="field-row">
                      <label className="field"><span>Your name</span><input value={buyName} onChange={(e) => setBuyName(e.target.value)} maxLength={40} /></label>
                      <label className="field"><span>Email or phone</span><input value={buyContact} onChange={(e) => setBuyContact(e.target.value)} maxLength={60} /></label>
                    </div>
                    <button className="btn primary" disabled={busy} onClick={() => run(() => api.buyListing(detail.listing.id, buyName, buyContact), null)}>
                      {busy ? 'Buying...' : `Buy for ${fmtINR(detail.listing.price)}`}
                    </button>
                    <p className="muted small">Seller keeps 75% · platform fee 25%</p>
                  </div>
                )}
              </div>
            )}

            {tab === 'edit' && (
              <div className="edit-tab">
                <p className="muted">Editing costs {fmtINR(editCost)} ({detail.area.pixels.toLocaleString('en-IN')} px × ₹1). You must prove ownership with the exact name and contact from the original purchase.</p>
                <label className="field"><span>Original display name</span><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} maxLength={40} /></label>
                <label className="field"><span>Original email/phone</span><input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={60} /></label>
                <div className="kind-tabs">
                  {[['color', 'Color'], ['emoji', 'Emoji'], ['text', 'Text'], ['image', 'Image']].map(([k, label]) => (
                    <button key={k} className={`kind-tab ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>{label}</button>
                  ))}
                </div>
                {kind === 'color' && <label className="field"><span>Fill color</span><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>}
                {kind === 'emoji' && (
                  <div className="field"><span>Emoji</span>
                    <div className="emoji-picker">{EMOJIS.map((e) => <button key={e} className={`emoji-opt ${emoji === e ? 'active' : ''}`} onClick={() => setEmoji(e)}>{e}</button>)}</div>
                  </div>
                )}
                {kind === 'text' && <label className="field"><span>Text (max 80)</span><input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} /></label>}
                {kind === 'image' && (
                  <label className="field"><span>Upload image (max 5MB)</span>
                    <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={(e) => onImage(e.target.files[0])} />
                    {preview && <img className="img-preview" src={preview} alt="preview" />}
                  </label>
                )}
                <label className="field"><span>Link (optional)</span><input value={link} onChange={(e) => setLink(e.target.value)} maxLength={300} /></label>
                <button className="btn primary" disabled={busy} onClick={() => run(() => api.edit(area.id, { ownerName, contact, kind, color, emoji, textContent: text, link, image }), `Updated for ${fmtINR(editCost)}.`)}>
                  {busy ? 'Saving...' : `Pay ${fmtINR(editCost)} and update`}
                </button>
              </div>
            )}

            {tab === 'resale' && (
              <div className="resale-tab">
                {detail.listing ? (
                  <>
                    <p className="muted">This area is currently listed for {fmtINR(detail.listing.price)}.</p>
                    <p className="muted small">Listing a new price replaces the current one. Resale splits: seller 75% · platform 25%.</p>
                  </>
                ) : (
                  <p className="muted">List this area for resale at any price. On sale: you keep 75%, platform takes 25%.</p>
                )}
                <label className="field"><span>Original display name</span><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} maxLength={40} /></label>
                <label className="field"><span>Original email/phone</span><input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={60} /></label>
                <label className="field"><span>List price (₹)</span><input type="number" value={listPrice} onChange={(e) => setListPrice(e.target.value)} min={100} max={100000000} placeholder="50000" /></label>
                <button className="btn primary" disabled={busy} onClick={() => run(() => api.listForResale(area.id, ownerName, contact, Number(listPrice)), 'Listed for resale.')}>
                  {busy ? 'Listing...' : 'List for resale'}
                </button>
              </div>
            )}

            {tab === 'flag' && (
              <div className="flag-tab">
                <p className="muted">Report illegal, harmful, phishing or malicious content. Ownership is not affected by a flag.</p>
                <label className="field"><span>Reason</span><textarea value={flagReason} onChange={(e) => setFlagReason(e.target.value)} maxLength={200} rows={3} placeholder="What's wrong with this area?" /></label>
                <button className="btn danger" disabled={busy} onClick={() => run(() => api.flag(area.id, flagReason), 'Flagged for review.')}>
                  {busy ? 'Sending...' : 'Flag for review'}
                </button>
              </div>
            )}

            {msg && <div className="success">{msg}</div>}
            {error && <div className="error">{error}</div>}
          </>
        )}
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}