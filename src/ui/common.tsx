import type { ReactNode } from 'react';
import type { RanOn } from '../ai/routingLog';
import type { ConfigStatus } from '../ai/env';
import type { DeviceState } from './useDevice';

export function Link({ to, children, className = '' }: { to: string; children: ReactNode; className?: string }) {
  return (
    <a href={to} className={className} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); window.history.pushState({}, '', to); window.dispatchEvent(new PopStateEvent('popstate'));
    }}>{children}</a>
  );
}

export function RanOnBadge({ ranOn }: { ranOn: RanOn }) {
  const laptop = ranOn === 'on_device';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${laptop ? 'bg-accent-soft text-accent-dark' : 'bg-warm-soft text-warm'}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${laptop ? 'bg-accent' : 'bg-warm'}`} />
      {laptop ? 'Laptop' : 'Cloud'}
    </span>
  );
}

export function Notice({ tone, title, children }: { tone: 'info' | 'warn' | 'error'; title?: string; children: ReactNode }) {
  const c = tone === 'error' ? 'bg-danger-soft border-danger/30 text-danger' : tone === 'warn' ? 'bg-warm-soft border-warm/30 text-warm' : 'bg-accent-soft border-accent/30 text-accent-dark';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${c}`}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-0.5' : ''}>{children}</div>
    </div>
  );
}

export function SetupNotice({ status }: { status: ConfigStatus }) {
  if (status.ok) return null;
  return (
    <Notice tone="warn" title="Firebase keys missing, see SETUP.md">
      <p>AI actions are switched off until the keys are added. Rules-based sorting and all local analytics still work on your own file.</p>
      {status.missing.length > 0 && <p className="num mt-1 break-all text-xs">Missing: {status.missing.join(', ')}</p>}
      {status.appCheck === 'missing' && <p className="mt-1 text-xs">Also set VITE_RECAPTCHA_SITE_KEY (hosted) or VITE_APPCHECK_DEBUG_TOKEN (dev).</p>}
    </Notice>
  );
}

const LABEL = { unsupported: 'Not available', downloadable: 'Needs download', downloading: 'Downloading', ready: 'Ready' } as const;

export function DevicePanel({ device, aiConfigured }: { device: DeviceState; aiConfigured: boolean }) {
  const { info, preparing, progress, error } = device;
  const status = info?.status;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${status === 'ready' ? 'bg-accent-soft text-accent-dark' : status === 'unsupported' ? 'bg-danger-soft text-danger' : 'bg-warm-soft text-warm'}`}>
          {status ? LABEL[status] : 'Checking…'}
        </span>
        <p className="text-sm text-muted">{info?.detail ?? 'Checking this browser…'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost" onClick={() => void device.check()}>Check device</button>
        <button className="btn btn-primary" disabled={!aiConfigured || preparing || status === 'ready' || status === 'unsupported' || !status} onClick={() => void device.prepare()}>
          {preparing ? 'Preparing…' : 'Prepare on-device AI'}
        </button>
      </div>
      {(preparing || (progress !== null && progress < 1)) && (
        <div role="progressbar" aria-label="On-device model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress ?? 0) * 100)} className="h-2 w-full overflow-hidden rounded-full bg-line">
          <div className="h-full bg-accent transition-all" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
        </div>
      )}
      {!aiConfigured && <p className="text-sm text-warm">Firebase keys missing, see SETUP.md. The on-device model is driven through Firebase AI Logic.</p>}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
