import { fmtINR } from '../api';

const TYPE_META = {
  purchase: { label: 'bought', cls: 'ev-purchase' },
  resale: { label: 'resold', cls: 'ev-resale' },
  edit: { label: 'edited', cls: 'ev-edit' },
  listed: { label: 'listed for', cls: 'ev-listed' },
};

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function Feed({ feed }) {
  return (
    <div className="feed">
      <div className="feed-head">
        <span className="live-dot" />
        LIVE ACTIVITY
      </div>
      <div className="feed-list">
        {feed.map((e) => {
          const meta = TYPE_META[e.type] || TYPE_META.purchase;
          return (
            <div className="feed-item" key={`${e.type}-${e.id}`}>
              <div className="feed-swatch" style={{ background: e.type === 'listed' ? '#facc15' : '#3b82f6' }} />
              <div className="feed-text">
                <strong>{e.actor_name || e.area_owner}</strong> {meta.label}{' '}
                {e.type === 'listed' ? (
                  <span className="feed-price">{fmtINR(e.amount)}</span>
                ) : (
                  <span className="feed-price">{fmtINR(e.amount)}</span>
                )}
                <span className="feed-dim"> · {e.w}×{e.h} area</span>
                <div className="feed-time">{timeAgo(e.created_at)}</div>
              </div>
            </div>
          );
        })}
        {feed.length === 0 && <div className="feed-dim">Nothing yet — be the first!</div>}
      </div>
    </div>
  );
}