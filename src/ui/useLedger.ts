import { useCallback, useMemo, useRef, useState } from 'react';
import { categorizeTxns, correctMerchant, countStats, type AiRunStats, type SortStats } from '../ai/categorize';
import { resetLog } from '../ai/routingLog';
import { friendlyError } from '../ai/errors';
import type { Category, RawTxn, Txn } from '../core/categories';
import { flipSigns, parseCsv, type ColumnMapping, type Currency, type DateOrder, type ParseResult } from '../core/csv';
import { parseStatementPages, PdfPasswordError, type PdfChecks } from '../core/pdf';
import { aggregate } from '../core/aggregate';
import { detectRecurring } from '../core/recurring';
import { setDisplayCurrency } from './format';

export type Stage = 'landing' | 'mapping' | 'review' | 'sorting' | 'dashboard';
export interface PdfInfo { layout: string; checks: PdfChecks; txns: RawTxn[]; opening: number | null; closing: number | null; warning?: string }
export type PasswordPrompt = { wrong: boolean } | null;

export function useLedger() {
  const [stage, setStage] = useState<Stage>('landing');
  const [fileName, setFileName] = useState('');
  const [text, setText] = useState('');
  const [parse, setParse] = useState<ParseResult | null>(null);
  const [pdf, setPdf] = useState<PdfInfo | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [currency, setCurrency] = useState<Currency>('USD');
  const [txns, setTxns] = useState<Txn[]>([]);
  const [stats, setStats] = useState<SortStats | null>(null);
  const [progress, setProgress] = useState<AiRunStats | null>(null);
  const [usedAI, setUsedAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState<PasswordPrompt>(null);
  const pdfBytes = useRef<Uint8Array | null>(null);
  setDisplayCurrency(currency);

  const fresh = (name: string) => { resetLog(); setFileName(name); setTxns([]); setStats(null); setAiError(null); setError(null); setPdf(null); setParse(null); };

  const afterParse = (p: ParseResult) => {
    setParse(p); setError(null); setCurrency(p.currency);
    if (!p.mapping) { setStage('mapping'); setError(p.error ?? null); }
    else if (p.error) { setError(p.error); setStage('landing'); }
    else { setFlipped(p.mostlyPositive); setStage('review'); }
  };

  const loadText = useCallback((name: string, t: string) => {
    fresh(name); setText(t);
    try { afterParse(parseCsv(t)); } catch (e) { setError(`Could not read that file: ${e instanceof Error ? e.message : String(e)}`); setStage('landing'); }
  }, []);

  /** Try to open the PDF (password only from the modal; it is never stored). */
  const tryPdf = useCallback(async (password?: string) => {
    if (!pdfBytes.current) return;
    setBusy(true);
    try {
      const { openPdf } = await import('../data/pdfBrowser');
      const pages = await openPdf(pdfBytes.current, password);
      pdfBytes.current = null; setPasswordPrompt(null);
      const s = parseStatementPages(pages);
      if (s.error) { setError(s.error); setStage('landing'); return; }
      setCurrency(s.currency); setFlipped(false);
      setPdf({ layout: s.layout, checks: s.checks, txns: s.txns, opening: s.opening, closing: s.closing, warning: s.warning });
      setStage('review');
    } catch (e) {
      if (e instanceof PdfPasswordError) { setPasswordPrompt({ wrong: e.reason === 'wrong' || !!password }); return; }
      pdfBytes.current = null; setPasswordPrompt(null);
      setError(`Could not read that PDF: ${e instanceof Error ? e.message : String(e)}`); setStage('landing');
    } finally { setBusy(false); }
  }, []);

  const loadFile = useCallback(async (f: File) => {
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      fresh(f.name);
      pdfBytes.current = new Uint8Array(await f.arrayBuffer());
      await tryPdf();
    } else if (/\.(xlsx?|ods)$/i.test(f.name)) {
      fresh(f.name); setError('Excel files are not supported. Export the statement as CSV, or download a CSV or text PDF from your bank.');
    } else loadText(f.name, await f.text());
  }, [loadText, tryPdf]);

  const cancelPassword = useCallback(() => { pdfBytes.current = null; setPasswordPrompt(null); setStage('landing'); }, []);

  const applyMapping = useCallback((m: ColumnMapping) => afterParse(parseCsv(text, m)), [text]);
  const setDateOrder = useCallback((o: DateOrder) => { if (parse?.mapping) setParse({ ...parseCsv(text, parse.mapping, { dateOrder: o }), dateAmbiguous: true }); }, [parse, text]);

  const raw: RawTxn[] = useMemo(() => {
    const base = pdf ? pdf.txns : parse ? parse.txns : [];
    return flipped ? flipSigns(base) : base;
  }, [parse, pdf, flipped]);

  const abortRef = useRef<AbortController | null>(null);
  /** prep runs first (e.g. model warm-up) while the screen shows "Waking up the private AI". */
  const startSort = useCallback(async (useAI: boolean, prep?: () => Promise<unknown>) => {
    setStage('sorting'); setProgress(null); setAiError(null); setUsedAI(useAI);
    const ac = new AbortController(); abortRef.current = ac;
    try {
      if (useAI && prep) await Promise.race([prep().catch(() => undefined), new Promise((r) => ac.signal.addEventListener('abort', r, { once: true }))]);
      const r = await categorizeTxns(raw, useAI, setProgress, { signal: ac.signal });
      setTxns(r.txns); setStats(r.stats); setAiError(r.aiError ?? null); setStage('dashboard');
    } catch (e) {
      setError(friendlyError(e)); setStage('review');
    }
  }, [raw]);

  /** Stop the on-device sort; unsorted rows stay "Other". Never falls back to the cloud. */
  const skipRest = useCallback(() => abortRef.current?.abort(), []);

  const correct = useCallback(async (merchant: string, category: Category) => {
    const next = await correctMerchant(txns, merchant, category);
    setTxns(next);
    setStats(countStats(next));
  }, [txns]);

  const reset = useCallback(() => { resetLog(); pdfBytes.current = null; setPasswordPrompt(null); setStage('landing'); setParse(null); setPdf(null); setTxns([]); setStats(null); setError(null); setAiError(null); }, []);

  const recurring = useMemo(() => detectRecurring(txns), [txns]);
  const summary = useMemo(() => aggregate(txns, recurring), [txns, recurring]);

  return {
    stage, fileName, parse, pdf, flipped, setFlipped, currency, setCurrency, setDateOrder, raw, txns, stats, progress, usedAI, aiError, error, busy,
    passwordPrompt, tryPdf, skipRest, cancelPassword, loadText, loadFile, applyMapping, startSort, correct, reset, recurring, summary,
  };
}
export type Ledger = ReturnType<typeof useLedger>;
