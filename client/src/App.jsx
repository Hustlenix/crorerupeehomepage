import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import Canvas from './components/Canvas';
import StatsBar from './components/StatsBar';
import Feed from './components/Feed';
import BuyModal from './components/BuyModal';
import AreaModal from './components/AreaModal';
import Marketplace from './components/Marketplace';
import AdminPage from './components/AdminPage';
import './styles.css';

export default function App() {
  const [page, setPage] = useState('home');
  const [canvasInfo, _setCanvasInfo] = useState({ width: 3200, height: 3125, totalPixels: 10000000, pixelPrice: 10, minSelect: 10, editFeePerPixel: 1 });
  const [areas, setAreas] = useState([]);
  const [stats, setStats] = useState(null);
  const [feed, setFeed] = useState([]);
  const [marketplace, setMarketplace] = useState([]);
  const [buyRect, setBuyRect] = useState(null);
  const [openArea, setOpenArea] = useState(null);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [a, s, f, m] = await Promise.all([api.getAreas(), api.getStats(), api.getFeed(60), api.getMarketplace()]);
      setAreas(a); setStats(s); setFeed(f); setMarketplace(m);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    api.getAreas().then((a) => setAreas(a)).catch((e) => setError(e.message));
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  const listedByArea = useMemo(() => {
    const m = new Map();
    for (const l of marketplace) m.set(l.area_id, l);
    return m;
  }, [marketplace]);

  const areasWithListing = useMemo(
    () => areas.map((a) => ({ ...a, listing: listedByArea.get(a.id) || null })),
    [areas, listedByArea]
  );

  const onPurchased = (area) => {
    refresh();
    setOpenArea(area);
  };

  const onAreaClick = (area) => setOpenArea(area);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={() => setPage('home')}>
          <span className="brand-logo">₹</span>
          <div>
            <div className="brand-name">Crore Rupee Homepage</div>
            <div className="brand-tag">1 crore pixels · ₹10 each · own a piece of internet history</div>
          </div>
        </div>
        <nav className="nav">
          <button className={`nav-btn ${page === 'home' ? 'active' : ''}`} onClick={() => setPage('home')}>Canvas</button>
          <button className={`nav-btn ${page === 'marketplace' ? 'active' : ''}`} onClick={() => setPage('marketplace')}>Marketplace{stats?.activeListings ? ` (${stats.activeListings})` : ''}</button>
          <button className={`nav-btn ${page === 'admin' ? 'active' : ''}`} onClick={() => setPage('admin')}>Admin</button>
        </nav>
      </header>

      {error && <div className="error-banner">Connection problem: {error}</div>}

      {page === 'home' && (
        <main className="home">
          <StatsBar stats={stats} canvasInfo={canvasInfo} />
          <div className="home-grid">
            <div className="canvas-column">
              <Canvas
                areas={areasWithListing}
                canvasInfo={canvasInfo}
                onBuy={setBuyRect}
                onAreaClick={onAreaClick}
                listedAreaIds={listedByArea}
              />
            </div>
            <aside className="side-column">
              <Feed feed={feed} />
              <div className="how-box">
                <h3>How it works</h3>
                <ol>
                  <li><strong>Select</strong> any empty rectangle on the canvas (min 10×10 px).</li>
                  <li><strong>Pay</strong> ₹10 per pixel — demo checkout, no real money.</li>
                  <li><strong>Publish</strong> instantly: color, emoji, text or an image, plus an optional link.</li>
                  <li><strong>Own it forever.</strong> Edit anytime for ₹1/pixel, or list it for resale — sellers keep 75%, platform takes 25%.</li>
                </ol>
                <p className="small muted">Your space is permanent, public, and in the record forever — like the 2005 Million Dollar Homepage, but Indian, and resellable.</p>
              </div>
            </aside>
          </div>
        </main>
      )}

      {page === 'marketplace' && <main className="page"><Marketplace canvasInfo={canvasInfo} /></main>}
      {page === 'admin' && <main className="page"><AdminPage /></main>}

      <footer className="footer">
        <span>The Crore Rupee Homepage — a public canvas experiment. 3200 × 3125 = 1 crore pixels. Fixed supply. No more will ever exist.</span>
      </footer>

      {buyRect && (
        <BuyModal rect={buyRect} canvasInfo={canvasInfo} onClose={() => setBuyRect(null)} onPurchased={onPurchased} />
      )}
      {openArea && (
        <AreaModal area={openArea} canvasInfo={canvasInfo} onClose={() => setOpenArea(null)} onChanged={() => refresh()} />
      )}
    </div>
  );
}