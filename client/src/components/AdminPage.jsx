import { useState } from 'react';
import { api } from '../api';

export default function AdminPage() {
  const [key, setKey] = useState('');
  const [authed, setAuthed] = useState(false);
  const [flags, setFlags] = useState([]);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = async (k) => {
    setError(null);
    try {
      const res = await api.adminFlags(k);
      setFlags(res);
      setAuthed(true);
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async (areaId) => {
    setError(null);
    try {
      await api.adminRemoveContent(areaId, key);
      setMsg('Content removed. Ownership preserved.');
      load(key);
    } catch (e) {
      setError(e.message);
    }
  };

  if (!authed) {
    return (
      <div className="admin-page">
        <h1 className="page-title">Admin</h1>
        <p className="page-sub">Enter the admin key to review flagged areas.</p>
        <div className="admin-login">
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin key" />
          <button className="btn primary" onClick={() => load(key)}>Unlock</button>
        </div>
        {error && <div className="error">{error}</div>}
      </div>
    );
  }

  return (
    <div className="admin-page">
      <h1 className="page-title">Flagged areas</h1>
      <p className="page-sub">Review reports. Removing content blanks the area but keeps the public ownership record, per the constitution.</p>
      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      {flags.length === 0 ? (
        <div className="page-muted">No flags. The canvas is peaceful.</div>
      ) : (
        <table className="flags-table">
          <thead><tr><th>Area</th><th>Owner</th><th>Reason</th><th>When</th><th /></tr></thead>
          <tbody>
            {flags.map((f) => (
              <tr key={f.flag_id}>
                <td>#{f.area_id} · {f.w}×{f.h} px</td>
                <td>{f.owner_name}</td>
                <td>{f.reason}</td>
                <td>{new Date(f.created_at).toLocaleString('en-IN')}</td>
                <td>
                  {f.content_removed ? <span className="muted">already removed</span> : (
                    <button className="btn danger small" onClick={() => remove(f.area_id)}>Remove content</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}