import { useState } from 'react';
import { api, fmtINR } from '../api';

const EMOJIS = ['\u{1F525}', '\u{1F680}', '\u{1F3C6}', '\u{1F9E1}', '\u{1F49B}', '\u{1F3B5}', '\u{1F389}', '\u{1F4A1}', '\u{1F6A9}', '\u{1F1EE}\u{1F1F3}', '\u{1F96D}', '\u{1F9C1}', '\u2615', '\u{1F3CF}', '\u{1F6FA}', '\u{1F682}', '\u{1F3EF}', '\u{1F33F}'];

export default function BuyModal({ rect, canvasInfo, onClose, onPurchased }) {
  const [step, setStep] = useState('content');
  const [ownerName, setOwnerName] = useState('');
  const [contact, setContact] = useState('');
  const [kind, setKind] = useState('color');
  const [color, setColor] = useState('#3b82f6');
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(null);

  const pixels = rect.w * rect.h;
  const price = pixels * canvasInfo.pixelPrice;

  const onImage = (f) => {
    setImage(f);
    if (f) {
      const reader = new FileReader();
      reader.onload = () => setPreview(reader.result);
      reader.readAsDataURL(f);
    } else setPreview(null);
  };

  const submit = async () => {
    setError(null);
    setPaying(true);
    try {
      const res = await api.purchase({ ...rect, ownerName, contact, kind, color, emoji, textContent: text, link, image });
      setDone({ message: res.message, price: res.price });
      setStep('done');
      onPurchased(res.area);
    } catch (e) {
      setError(e.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={step === 'done' ? onClose : undefined}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {step === 'done' ? (
          <div className="done-box">
            <div className="done-check">\u2713</div>
            <h2>You own this space!</h2>
            <p>{done?.message}</p>
            <p className="muted">It is live on the canvas right now. Keep this note: your ownership is tied to <strong>{ownerName}</strong> and <strong>{contact}</strong> — you will need both to edit or resell.</p>
            <button className="btn primary" onClick={onClose}>Back to canvas</button>
          </div>
        ) : (
          <>
            <h2>Claim this space</h2>
            <div className="rect-summary">
              <strong>{rect.w} × {rect.h}</strong> &middot; {pixels.toLocaleString('en-IN')} pixels &middot; <span className="price">{fmtINR(price)}</span>
            </div>

            <label className="field">
              <span>Display name</span>
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Your name or brand" maxLength={40} />
            </label>
            <label className="field">
              <span>Email or phone (proves ownership)</span>
              <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="you@example.com or +91..." maxLength={60} />
            </label>

            <div className="kind-tabs">
              {[['color', 'Color'], ['emoji', 'Emoji'], ['text', 'Text'], ['image', 'Image']].map(([k, label]) => (
                <button key={k} className={`kind-tab ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>{label}</button>
              ))}
            </div>

            {kind === 'color' && (
              <div className="field-row">
                <label className="field">
                  <span>Fill color</span>
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                </label>
              </div>
            )}
            {kind === 'emoji' && (
              <div className="field">
                <span>Pick an emoji</span>
                <div className="emoji-picker">
                  {EMOJIS.map((e) => (
                    <button key={e} className={`emoji-opt ${emoji === e ? 'active' : ''}`} onClick={() => setEmoji(e)}>{e}</button>
                  ))}
                </div>
              </div>
            )}
            {kind === 'text' && (
              <label className="field">
                <span>Text (max 80 chars)</span>
                <input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder="Your message here" />
              </label>
            )}
            {kind === 'image' && (
              <label className="field">
                <span>Upload image (PNG/JPG/GIF/WebP, max 5MB)</span>
                <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={(e) => onImage(e.target.files[0])} />
                {preview && <img className="img-preview" src={preview} alt="preview" />}
              </label>
            )}
            <label className="field">
              <span>Optional link</span>
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://..." maxLength={300} />
            </label>

            {error && <div className="error">{error}</div>}

            <div className="fake-pay">
              <div className="fake-pay-label">Demo payment (no real money)</div>
              <button className="btn primary pay-btn" disabled={paying} onClick={submit}>
                {paying ? 'Processing...' : `Pay ${fmtINR(price)} \u2014 UPI Demo`}
              </button>
            </div>
            <button className="btn ghost" onClick={onClose}>Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}