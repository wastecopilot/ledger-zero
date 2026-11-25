import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { configStatus } from './ai/env';
import { Dashboard } from './ui/Dashboard';
import { Lab } from './ui/Lab';
import { Landing, Sorting } from './ui/Landing';
import { Link, Notice, SetupNotice } from './ui/common';
import { PrivacyMeter, RoutingDrawer } from './ui/PrivacyMeter';
import { useDevice } from './ui/useDevice';
import { useLedger } from './ui/useLedger';

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [logOpen, setLogOpen] = useState(false);
  const cfg = configStatus();
  const aiConfigured = cfg.ok;
  const device = useDevice(aiConfigured);
  const ledger = useLedger();

  useEffect(() => {
    const h = () => setPath(window.location.pathname);
    window.addEventListener('popstate', h); return () => window.removeEventListener('popstate', h);
  }, []);

  const lab = path.replace(/\/$/, '') === '/lab';
  const showMeter = !lab && (ledger.stage === 'sorting' || ledger.stage === 'dashboard');

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="display flex items-center gap-2 text-xl font-semibold"><span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">0</span>Ledger Zero</Link>
          <nav aria-label="Main" className="flex gap-4 text-sm font-semibold"><Link to="/" className="hover:text-accent">Coach</Link><Link to="/lab" className="hover:text-accent">Lab</Link></nav>
        </div>
      </header>
      {showMeter && <PrivacyMeter ledger={ledger} onOpenLog={() => setLogOpen(true)} />}
      <main id="main">
        <div className="mx-auto max-w-5xl space-y-3 px-6 pt-4">
          <SetupNotice status={cfg} />
          {device.info?.status === 'unsupported' && (
            <Notice tone="warn" title="Built-in browser AI not available here">{device.info.detail} Sorting falls back to rules only. Still nothing is uploaded.</Notice>
          )}
        </div>
        {lab ? <Lab device={device} aiConfigured={aiConfigured} /> : (
          ledger.stage === 'sorting' ? <Sorting ledger={ledger} /> :
          ledger.stage === 'dashboard' ? <Dashboard ledger={ledger} aiConfigured={aiConfigured} /> :
          <Landing ledger={ledger} device={device} aiConfigured={aiConfigured} />
        )}
      </main>
      <RoutingDrawer open={logOpen} onClose={() => setLogOpen(false)} />
      <footer className="mt-12 border-t border-line py-6 text-center text-xs text-muted">Not financial advice. Ledger Zero runs in your browser; your transactions never leave it. Apache-2.0.</footer>
    </MotionConfig>
  );
}
