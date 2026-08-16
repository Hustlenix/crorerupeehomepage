import { fmtINR } from '../api';

export default function StatsBar({ stats, canvasInfo }) {
  const sold = stats?.pixelsSold || 0;
  const pct = stats?.percentSold || 0;
  const remaining = stats?.pixelsRemaining || canvasInfo.totalPixels;
  return (
    <div className="stats-bar">
      <div className="stat">
        <div className="stat-num">{(sold / 100000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh</div>
        <div className="stat-label">pixels sold</div>
      </div>
      <div className="stat">
        <div className="stat-num">{pct.toFixed(2)}%</div>
        <div className="stat-label">of canvas sold</div>
      </div>
      <div className="stat">
        <div className="stat-num">{fmtINR(stats?.totalRevenue || 0)}</div>
        <div className="stat-label">raised (initial + fees)</div>
      </div>
      <div className="stat">
        <div className="stat-num">{stats?.areaCount || 0}</div>
        <div className="stat-label">areas owned</div>
      </div>
      <div className="stat">
        <div className="stat-num">{stats?.activeListings || 0}</div>
        <div className="stat-label">resale listings</div>
      </div>
      <div className="stat">
        <div className="stat-num">{(remaining / 100000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh</div>
        <div className="stat-label">pixels remaining</div>
      </div>
    </div>
  );
}