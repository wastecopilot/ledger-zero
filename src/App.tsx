import { useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { Compass } from 'lucide-react';
import { configStatus } from './ai/env';
import { Link, Logo, SiteFooter, usePath } from './ui/common';
import { LandingPage } from './ui/LandingPage';
import { UnderTheHood } from './ui/UnderTheHood';
import { Workspace } from './ui/Workspace';
import { useDevice } from './ui/useDevice';
import { useLedger } from './ui/useLedger';
import { recordStats } from './ui/sessionData';

const TITLES: Record<string, string> = {
  '/': 'Ledger Zero: an AI money coach that never sees your transactions',
  '/app': 'Your statement · Ledger Zero',
  '/under-the-hood': 'Under the hood · Ledger Zero',
};

export default function App() {
  const path = usePath();
  const aiConfigured = configStatus().ok;
  const device = useDevice(aiConfigured);
  const ledger = useLedger();
  const route = path === '/lab' ? '/under-the-hood' : path;
  useEffect(() => { recordStats(ledger.stats); }, [ledger.stats]);
  useEffect(() => { document.title = TITLES[route] ?? 'Page not found · Ledger Zero'; }, [route]);

  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-white focus:p-3 focus:shadow">Skip to content</a>
      {route === '/' ? <LandingPage ledger={ledger} />
        : route === '/app' ? <Workspace ledger={ledger} device={device} aiConfigured={aiConfigured} />
        : route === '/under-the-hood' ? <UnderTheHood ledger={ledger} device={device} aiConfigured={aiConfigured} />
        : <NotFound />}
    </MotionConfig>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="wrap flex h-16 items-center"><Logo /></header>
      <main id="main" className="wrap flex flex-1 flex-col items-center justify-center py-24 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-warm-soft text-warm" aria-hidden><Compass size={28} /></span>
        <h1 className="display mt-5 text-4xl">This page wandered off</h1>
        <p className="mt-2 text-muted">The page you're looking for doesn't exist.</p>
        <div className="mt-6 flex gap-3"><Link to="/" className="btn btn-ghost">Home</Link><Link to="/app" className="btn btn-primary">Open the app</Link></div>
      </main>
      <SiteFooter />
    </div>
  );
}
