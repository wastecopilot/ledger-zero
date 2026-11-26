import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { RanOn } from '../ai/routingLog';
import type { DeviceState } from './useDevice';

// ---------- tiny router ----------
export function navigate(to: string) {
  if (window.location.pathname + window.location.hash === to) return;
  window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (!to.includes('#')) window.scrollTo({ top: 0 });
}
export function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const h = () => setPath(window.location.pathname);
    window.addEventListener('popstate', h); return () => window.removeEventListener('popstate', h);
  }, []);
  return path.replace(/\/+$/, '') || '/';
}
export function Link({ to, children, className = '', ...rest }: { to: string; children: ReactNode; className?: string; 'aria-label'?: string }) {
  return (
    <a href={to} className={className} {...rest} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || to.startsWith('#') || /^https?:/.test(to)) return;
      e.preventDefault(); navigate(to);
    }}>{children}</a>
  );
}

// ---------- brand ----------
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0f6b5c" /><circle cx="16" cy="16" r="7.5" fill="none" stroke="#faf7f1" strokeWidth="3" />
      <path d="M11 21 21 11" stroke="#c76a2b" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
export const Logo = () => (
  <Link to="/" className="flex items-center gap-2.5 font-semibold" aria-label="Ledger Zero home"><LogoMark /><span className="display text-xl">Ledger Zero</span></Link>
);

export function SiteFooter() {
  const repo = import.meta.env.VITE_REPO_URL as string | undefined;
  return (
    <footer className="mt-20 border-t border-line bg-paper-2/60">
      <div className="wrap flex flex-col gap-4 py-10 text-sm text-muted md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2"><LogoMark size={22} /><span>Ledger Zero · Not financial advice · Apache-2.0</span></div>
        <nav aria-label="Footer" className="flex flex-wrap gap-5">
          <Link to="/app" className="hover:text-ink">Open the app</Link>
          <Link to="/under-the-hood" className="hover:text-ink">Under the hood</Link>
          {repo && <a href={repo} className="hover:text-ink" rel="noopener noreferrer" target="_blank">Source code</a>}
        </nav>
      </div>
    </footer>
  );
}

export const Disclaimer = () => <p className="text-xs text-muted">Not professional financial advice.</p>;

// ---------- feedback ----------
export function Notice({ tone, title, children, action }: { tone: 'info' | 'warn' | 'error' | 'good'; title?: string; children?: ReactNode; action?: ReactNode }) {
  const c = tone === 'error' ? 'bg-danger-soft border-danger/25 text-danger' : tone === 'warn' ? 'bg-warm-soft border-warm/25 text-warm' : tone === 'good' ? 'bg-accent-soft border-accent/25 text-accent-dark' : 'bg-white border-line text-ink';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${c}`}>
      <div>{title && <p className="font-semibold">{title}</p>}{children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}</div>
      {action}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    // Keep focus on an autoFocus child (e.g. Cancel); otherwise focus the dialog itself.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // lock page scroll while open
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [onClose]);
  // Portal to <body>: a parent with backdrop-filter (the sticky header) would otherwise trap position:fixed.
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-ink/45 p-4" onMouseDown={onClose}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={`card my-auto max-h-[calc(100dvh-2rem)] w-full overflow-y-auto p-6 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-[420px]'}`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="display text-2xl">{title}</h2>
          <button className="rounded-lg p-1 text-muted hover:text-ink" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} className="h-2.5 w-full overflow-hidden rounded-full bg-paper-2">
      <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${v}%` }} />
    </div>
  );
}

// ---------- technical (Under the hood only) ----------
export function RanOnBadge({ ranOn }: { ranOn: RanOn }) {
  const laptop = ranOn === 'on_device';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${laptop ? 'bg-accent-soft text-accent-dark' : 'bg-warm-soft text-warm'}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${laptop ? 'bg-accent' : 'bg-warm'}`} />{laptop ? 'On your laptop' : 'Cloud'}
    </span>
  );
}

const LABEL = { unsupported: 'Not available', downloadable: 'Needs download', downloading: 'Downloading', ready: 'Ready' } as const;
export function DevicePanel({ device, aiConfigured }: { device: DeviceState; aiConfigured: boolean }) {
  const { info, preparing, progress, error } = device;
  const status = info?.status;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${status === 'ready' ? 'bg-accent-soft text-accent-dark' : status === 'unsupported' ? 'bg-danger-soft text-danger' : 'bg-warm-soft text-warm'}`}>{status ? LABEL[status] : 'Checking…'}</span>
        <p className="text-sm text-muted">{info?.detail ?? 'Checking this browser…'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => void device.check()}>Check device</button>
        <button className="btn btn-primary btn-sm" disabled={!aiConfigured || preparing || status === 'ready' || status === 'unsupported' || !status} onClick={() => void device.prepare()}>
          {preparing ? 'Preparing…' : 'Prepare on-device AI'}
        </button>
      </div>
      {(preparing || (progress !== null && progress < 1)) && <Progress value={(progress ?? 0) * 100} label="On-device model download" />}
      {!aiConfigured && <p className="text-sm text-warm">Firebase keys missing, see SETUP.md. The on-device model is driven through Firebase AI Logic.</p>}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
