import { useEffect, useRef, useState } from 'react';

/** Password for a protected PDF. Kept only in this component's state, cleared after each submit, never logged or stored. */
export function PasswordModal({ wrong, busy, onSubmit, onCancel }: { wrong: boolean; busy: boolean; onSubmit: (pw: string) => void; onCancel: () => void }) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, [wrong]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [onCancel]);
  useEffect(() => () => setPw(''), []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) return;
    const value = pw;
    setPw('');
    onSubmit(value);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form role="dialog" aria-modal="true" aria-labelledby="pw-h" aria-describedby="pw-d" onSubmit={submit} className="card w-full max-w-md space-y-4 p-6 shadow-2xl">
        <h2 id="pw-h" className="display text-2xl">Password protected PDF</h2>
        <p id="pw-d" className="text-sm text-muted">This PDF is password protected. Enter the password. It stays in your browser and is never sent anywhere.</p>
        <div>
          <label className="label" htmlFor="pdf-pw">PDF password</label>
          <div className="flex gap-2">
            <input id="pdf-pw" ref={input} className="input flex-1" type={show ? 'text' : 'password'} autoComplete="off" value={pw}
              aria-invalid={wrong} aria-describedby={wrong ? 'pw-err' : undefined} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="btn btn-ghost !px-3" aria-pressed={show} onClick={() => setShow((s) => !s)}>{show ? 'Hide' : 'Show'}</button>
          </div>
          <p id="pw-err" aria-live="assertive" className="mt-2 min-h-5 text-sm font-semibold text-danger">{wrong ? 'Wrong password, try again' : ''}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!pw || busy}>{busy ? 'Opening…' : 'Open PDF'}</button>
        </div>
      </form>
    </div>
  );
}
