import { useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import heroSvg from '../assets/hero-privacy.svg?raw';
import { ArrowRight, BadgeCheck, CalendarClock, ChevronDown, FileText, Laptop, Lock, MessageCircleQuestion, PiggyBank, Repeat, ShieldCheck, Sparkles, Tags, Upload } from 'lucide-react';
import { Link, Logo, navigate, SiteFooter } from './common';
import type { Ledger } from './useLedger';
import { setHandoff } from './handoff';
import { otherSample, preferredSample, switchLabel, type SampleId } from './samples';

const fadeUp = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: 0.5 } };

export function LandingPage({ ledger }: { ledger: Ledger }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  void ledger; // the workspace consumes the handoff and loads the file
  // A chosen or dropped file is handed to /app in memory; cancelling the picker keeps you here.
  const open = (f?: File) => { if (!f) return; setHandoff({ kind: 'file', file: f }); navigate('/app'); };
  const pick = () => { if (input.current) { input.current.value = ''; input.current.click(); } };
  const preferred = preferredSample();
  function sample(which: SampleId = preferred) {
    setHandoff({ kind: 'sample', which });
    navigate('/app');
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/90 backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-7 text-sm font-medium text-muted md:flex">
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#privacy" className="hover:text-ink">Privacy</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
          </nav>
          <Link to="/app" className="btn btn-primary btn-sm">Open the app</Link>
        </div>
      </header>

      <main id="main">
        {/* Hero */}
        <section className={`wrap relative grid items-center gap-10 pb-20 pt-12 md:pt-20 min-[900px]:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] min-[900px]:gap-10 ${over ? 'rounded-3xl outline-2 outline-dashed outline-accent' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
          onDrop={(e) => { e.preventDefault(); setOver(false); open(e.dataTransfer.files[0]); }}>
          {over && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-accent-soft/90" aria-live="polite">
              <p className="display flex items-center gap-3 text-3xl text-accent-dark"><Upload size={28} aria-hidden /> Drop to analyse privately</p>
            </div>
          )}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="eyebrow">Private money coaching</p>
            <h1 className="display mt-4 text-[clamp(2.25rem,3.8vw,3.4rem)] leading-[1.08] [text-wrap:balance]">An AI money coach that never sees your transactions.</h1>
            <p className="mt-5 max-w-xl text-lg text-muted">Your statement is sorted by on-device AI on your laptop. Only category totals ever reach the cloud, and only when you ask for a savings plan.</p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <input ref={input} type="file" accept=".csv,.pdf,text/csv,application/pdf" className="sr-only" aria-label="Choose a bank statement" onChange={(e) => open(e.target.files?.[0])} />
              <button className="btn btn-primary px-6 py-3.5 text-base" onClick={pick}><Upload size={18} /> Drop a bank statement</button>
              <span className="flex flex-col text-sm">
                <span><button className="link" onClick={() => sample()}>Try a sample file</button> <span className="text-muted">(made-up transactions)</span></span>
                <span className="mt-1 text-xs text-muted"><button className="underline underline-offset-2 hover:text-ink" onClick={() => sample(otherSample(preferred))}>{switchLabel(preferred)}</button> (made-up transactions)</span>
              </span>
            </div>
          </motion.div>
          <HeroIllustration />
          <ul className="flex flex-wrap gap-2 min-[900px]:col-span-2 min-[900px]:-mt-4 min-[1100px]:flex-nowrap min-[1100px]:gap-1.5" aria-label="Highlights">
            {[[FileText, 'CSV and PDF'], [Lock, 'Password-protected PDFs'], [BadgeCheck, 'Free, no sign-up'], [Laptop, 'Works in Chrome on desktop']].map(([Icon, t]) => {
              const I = Icon as typeof FileText;
              return <li key={t as string} className="chip whitespace-nowrap text-muted min-[1100px]:px-2.5 min-[1100px]:text-[0.78rem]"><I size={14} className="text-accent" aria-hidden />{t as string}</li>;
            })}
          </ul>
        </section>

        {/* How it works */}
        <Section id="how" eyebrow="How it works" title="Three steps, about a minute">
          <ol className="grid gap-5 md:grid-cols-3">
            {[
              [Upload, 'Drop your statement', 'A CSV or PDF from your bank. Password-protected PDFs open right in this tab.'],
              [Sparkles, 'On-device AI sorts it', 'AI built into Chrome sorts every transaction on your laptop and spots recurring charges.'],
              [PiggyBank, 'Get your savings plan', 'Set a goal. Only your category totals are shared to write a plan you can act on this month.'],
            ].map(([Icon, t, d], i) => <Feature key={t as string} icon={Icon as typeof Upload} n={i + 1} title={t as string} body={d as string} />)}
          </ol>
        </Section>

        {/* Privacy */}
        <Section id="privacy" eyebrow="Private by design" title="Your statement stays with you" tint>
          <ul className="grid gap-5 md:grid-cols-3">
            {[
              [Laptop, 'Your file never leaves this tab', 'Reading, sorting and charts all happen inside your browser. Nothing is uploaded.'],
              [Lock, 'Your PDF password never leaves this tab', 'It unlocks the file in memory and is forgotten straight after.'],
              [ShieldCheck, 'The cloud only gets category totals', 'Like "Dining, per month". Never merchants, dates or individual amounts, and only when you click.'],
            ].map(([Icon, t, d]) => <Feature key={t as string} icon={Icon as typeof Upload} title={t as string} body={d as string} />)}
          </ul>
          <p className="mt-8 text-sm text-muted">Want proof? <Link to="/under-the-hood" className="link">See what happens under the hood</Link>.</p>
        </Section>

        {/* What you get */}
        <Section eyebrow="What you get" title="Clarity in one screen">
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [Tags, 'Automatic categories', 'Groceries, dining, bills and more, sorted for you. Fix any one with a click.'],
              [Repeat, 'Hidden subscriptions found', 'Recurring charges with their monthly and yearly cost.'],
              [CalendarClock, 'A savings plan', 'Concrete moves with amounts, plus a simple four-week plan.'],
              [MessageCircleQuestion, 'Ask a question', '"Can I afford a trip in March?" Answers based on your totals.'],
            ].map(([Icon, t, d]) => <Feature key={t as string} icon={Icon as typeof Upload} title={t as string} body={d as string} />)}
          </ul>
        </Section>

        {/* FAQ */}
        <Section id="faq" eyebrow="FAQ" title="Questions people ask" tint>
          <div className="mx-auto max-w-3xl divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            <Faq />
          </div>
        </Section>

        <section className="wrap mt-20">
          <motion.div {...fadeUp} className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-accent px-8 py-10 text-white md:flex-row md:items-center">
            <div><h2 className="display text-3xl">See where your money goes, privately.</h2><p className="mt-2 text-white/80">No account. Nothing uploaded.</p></div>
            <button className="btn bg-white text-accent-dark hover:bg-paper" onClick={pick}><Upload size={18} /> Drop a bank statement <ArrowRight size={18} /></button>
          </motion.div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

const FAQ: [string, string][] = [
  ['Is it free?', 'Yes. There is no sign-up, no subscription and no ads.'],
  ['Which browsers work?', 'Chrome on a desktop or laptop computer gives you the on-device AI. Other browsers still get basic sorting with built-in rules and all the charts.'],
  ['Where does my file go?', 'Nowhere. It is read inside this browser tab. When you ask for a savings plan, only category totals (for example, dining per month) are sent, and you can see exactly what before you click.'],
  ['Do you store anything?', 'Only on your own laptop: the categories you corrected, so we remember them next time. You can erase that at any time with "Forget everything on this laptop".'],
  ['Which files work?', 'CSV exports from most banks and text-based PDF statements, including password-protected ones. Scanned PDFs and spreadsheet files (.xlsx) are not supported.'],
  ['Is this financial advice?', 'No. Ledger Zero gives general, practical suggestions based on your totals. It is not professional financial advice.'],
];

function Section({ id, eyebrow, title, children, tint }: { id?: string; eyebrow: string; title: string; children: ReactNode; tint?: boolean }) {
  return (
    <section id={id} className={`scroll-mt-20 py-20 ${tint ? 'bg-paper-2/60' : ''}`}>
      <div className="wrap">
        <motion.div {...fadeUp} className="mb-10 max-w-2xl"><p className="eyebrow">{eyebrow}</p><h2 className="display mt-3 text-4xl">{title}</h2></motion.div>
        <motion.div {...fadeUp}>{children}</motion.div>
      </div>
    </section>
  );
}

function Feature({ icon: Icon, title, body, n }: { icon: typeof Upload; title: string; body: string; n?: number }) {
  return (
    <li className="card list-none p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-dark" aria-hidden><Icon size={20} /></span>
        {n && <span className="num text-sm font-semibold text-muted">Step {n}</span>}
      </div>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 text-muted">{body}</p>
    </li>
  );
}

/** Hero illustration, inlined (not <img>) so the page's Inter font applies. Its own aria-label is kept. */
function HeroIllustration() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="order-first mx-auto w-full max-w-[600px] self-center min-[900px]:order-none [&>svg]:h-auto [&>svg]:w-full"
      initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.15 }}
      dangerouslySetInnerHTML={{ __html: heroSvg }}
    />
  );
}

/** Single-open FAQ: opening one closes the others; clicking the open one closes it. */
function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  const reduce = useReducedMotion();
  return (
    <>
      {FAQ.map(([q, a], i) => {
        const isOpen = open === i;
        return (
          <div key={q}>
            <h3>
              <button type="button" id={`faq-q-${i}`} aria-expanded={isOpen} aria-controls={`faq-a-${i}`} onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold hover:bg-paper/60 focus-visible:outline-offset-[-3px]">
                {q}<ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div key="a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`}
                  initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.25, ease: 'easeOut' }} className="overflow-hidden">
                  <p className="px-5 pb-5 text-muted">{a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </>
  );
}
