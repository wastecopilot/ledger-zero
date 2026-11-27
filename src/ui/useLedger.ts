import { useCallback, useMemo, useRef, useState } from 'react';
import { applyAi, classifyMerchants, correctMerchant, countStats, prepareSort, type AiRunStats } from '../ai/categorize';
import { saveAi } from '../data/db';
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
  // Counters are derived from the rows themselves: one source of truth.
  const stats = useMemo(() => (txns.length ? countStats(txns) : null), [txns]);
  /** Live on-device sorting shown as a banner on the dashboard. */
  const [live, setLive] = useState<{ total: number; done: number; running: boolean; dismissed?: boolean } | null>(null);
  const [progress, setProgress] = useState<AiRunStats | null>(null);
  const [usedAI, setUsedAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [passwordPrompt, setPasswordPrompt] = useState<PasswordPrompt>(null);
  const pdfBytes = useRef<Uint8Array | null>(null);
  setDisplayCurrency(currency);

  const fresh = (name: string) => { resetLog(); setFileName(name); setTxns([]); setAiError(null); setError(null); setPdf(null); setParse(null); };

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
      fresh(f.name); setError('Spreadsheet files (.xlsx) are not supported. Export the statement as CSV, or download a CSV or text PDF from your bank.');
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
  /**
   * Opens the dashboard at once with rules and remembered categories, then lets the on-device model sort the
   * remaining shops in small batches, updating rows live. Never sends anything to the cloud for sorting.
   */
  const startSort = useCallback(async (useAI: boolean, prep?: () => Promise<unknown>) => {
    setAiError(null); setUsedAI(useAI); setLive(null); setError(null);
    const ac = new AbortController(); abortRef.current = ac;
    try {
      const { txns: base, todo, labelOf } = await prepareSort(raw);
      setTxns(base); setStage('dashboard');
      if (!useAI || !todo.length) return;
      setLive({ total: todo.length, done: 0, running: true });
      const aborted = new Promise((r) => ac.signal.addEventListener('abort', r, { once: true }));
      if (prep) await Promise.race([prep().catch(() => undefined), aborted]);
      const { fatal, skipped } = await classifyMerchants(todo, (p: AiRunStats) => setLive((l) => (l ? { ...l, done: p.done } : l)), {
        step: 'sort merchants', batchSize: 8, labelOf, signal: ac.signal,
        onBatch: (batch, cats) => {
          const results = new Map(batch.map((m, i) => [m, cats.get(i) ?? 'Other'] as const));
          setTxns((prev) => applyAi(prev, results));
          void saveAi([...results]); // includes "checked, left as Other"
        },
      });
      setAiError(fatal ?? (skipped ? 'Skipped by you' : null));
    } catch (e) {
      setError(friendlyError(e)); setStage('review');
    } finally {
      setLive((l) => (l ? { ...l, running: false } : l));
    }
  }, [raw]);
  const dismissLive = useCallback(() => setLive((l) => (l ? { ...l, dismissed: true } : l)), []);

  /** Stop the on-device sort; unsorted rows stay "Other". Never falls back to the cloud. */
  const skipRest = useCallback(() => abortRef.current?.abort(), []);

  const correct = useCallback(async (merchant: string, category: Category) => {
    const next = await correctMerchant(txns, merchant, category);
    setTxns(next);
      }, [txns]);

  const reset = useCallback(() => { abortRef.current?.abort(); setLive(null); resetLog(); pdfBytes.current = null; setPasswordPrompt(null); setStage('landing'); setParse(null); setPdf(null); setTxns([]); setError(null); setAiError(null); }, []);

  const recurring = useMemo(() => detectRecurring(txns), [txns]);
  const summary = useMemo(() => aggregate(txns, recurring), [txns, recurring]);

  return {
    stage, fileName, parse, pdf, flipped, setFlipped, currency, setCurrency, setDateOrder, raw, txns, stats, progress, usedAI, aiError, error, busy,
    passwordPrompt, tryPdf, skipRest, live, dismissLive, cancelPassword, loadText, loadFile, applyMapping, startSort, correct, reset, recurring, summary,
  };
}
export type Ledger = ReturnType<typeof useLedger>;
