import { useCallback, useMemo, useState } from 'react';
import { categorizeTxns, correctMerchant, type AiRunStats, type SortStats } from '../ai/categorize';
import { resetLog } from '../ai/routingLog';
import { friendlyError } from '../ai/errors';
import type { Category, RawTxn, Txn } from '../core/categories';
import { flipSigns, parseCsv, type ColumnMapping, type ParseResult } from '../core/csv';
import { aggregate } from '../core/aggregate';
import { detectRecurring } from '../core/recurring';

export type Stage = 'landing' | 'mapping' | 'review' | 'sorting' | 'dashboard';

export function useLedger() {
  const [stage, setStage] = useState<Stage>('landing');
  const [fileName, setFileName] = useState('');
  const [text, setText] = useState('');
  const [parse, setParse] = useState<ParseResult | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [stats, setStats] = useState<SortStats | null>(null);
  const [progress, setProgress] = useState<AiRunStats | null>(null);
  const [usedAI, setUsedAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const afterParse = (p: ParseResult) => {
    setParse(p); setError(null);
    if (!p.mapping) setStage('mapping');
    else if (p.error) { setError(p.error); setStage('landing'); }
    else { setFlipped(p.mostlyPositive); setStage('review'); }
  };

  const loadText = useCallback((name: string, t: string) => {
    resetLog(); setFileName(name); setText(t); setTxns([]); setStats(null); setAiError(null);
    try { afterParse(parseCsv(t)); } catch (e) { setError(`Could not read that file: ${e instanceof Error ? e.message : String(e)}`); setStage('landing'); }
  }, []);

  const applyMapping = useCallback((m: ColumnMapping) => afterParse(parseCsv(text, m)), [text]);

  const raw: RawTxn[] = useMemo(() => (parse ? (flipped ? flipSigns(parse.txns) : parse.txns) : []), [parse, flipped]);

  const startSort = useCallback(async (useAI: boolean) => {
    setStage('sorting'); setProgress(null); setAiError(null); setUsedAI(useAI);
    try {
      const r = await categorizeTxns(raw, useAI, setProgress);
      setTxns(r.txns); setStats(r.stats); setAiError(r.aiError ?? null); setStage('dashboard');
    } catch (e) {
      setError(friendlyError(e)); setStage('review');
    }
  }, [raw]);

  const correct = useCallback(async (merchant: string, category: Category) => {
    const next = await correctMerchant(txns, merchant, category);
    setTxns(next);
    setStats((s) => (s ? { ...s, rules: next.filter((t) => t.source === 'rules').length, ai: next.filter((t) => t.source === 'ai').length, user: next.filter((t) => t.source === 'user').length, unsorted: next.filter((t) => t.source === 'default').length } : s));
  }, [txns]);

  const reset = useCallback(() => { resetLog(); setStage('landing'); setParse(null); setTxns([]); setStats(null); setError(null); setAiError(null); }, []);

  const recurring = useMemo(() => detectRecurring(txns), [txns]);
  const summary = useMemo(() => aggregate(txns, recurring), [txns, recurring]);

  return { stage, fileName, parse, flipped, setFlipped, raw, txns, stats, progress, usedAI, aiError, error, loadText, applyMapping, startSort, correct, reset, recurring, summary };
}
export type Ledger = ReturnType<typeof useLedger>;
