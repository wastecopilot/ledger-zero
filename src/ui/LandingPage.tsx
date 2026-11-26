import { useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BadgeCheck, CalendarClock, ChevronDown, FileText, Laptop, Lock, MessageCircleQuestion, PiggyBank, Repeat, ShieldCheck, Sparkles, Tags, Upload } from 'lucide-react';
import { Link, Logo, navigate, SiteFooter } from './common';
import type { Ledger } from './useLedger';

const fadeUp = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: 0.5 } };

export function LandingPage({ ledger }: { ledger: Ledger }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const open = (f?: File) => { if (!f) return; void ledger.loadFile(f); navigate('/app'); };
  async function sample() {
    const res = await fetch('/sample-statement.csv');
    ledger.loadText('sample-statement.csv', await res.text());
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
        <section className="wrap grid items-center gap-12 pb-20 pt-16 md:pt-24 lg:grid-cols-[1.1fr_.9fr]"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); open(e.dataTransfer.files[0]); }}>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="eyebrow">Private money coaching</p>
            <h1 className="display mt-4 text-5xl leading-[1.05] md:text-6xl">An AI money coach that never sees your transactions.</h1>
            <p className="mt-5 max-w-xl text-lg text-muted">Your statement is sorted by private AI on your laptop. Only category totals ever reach the cloud, and only when you ask for a savings plan.</p>
            <div className={`mt-8 flex flex-wrap items-center gap-5 rounded-2xl transition ${over ? 'bg-accent-soft p-3' : ''}`}>
              <input ref={input} type="file" accept=".csv,.pdf,text/csv,application/pdf" className="sr-only" aria-label="Choose a bank statement" onChange={(e) => open(e.target.files?.[0])} />
              <button className="btn btn-primary px-6 py-3.5 text-base" onClick={() => input.current?.click()}><Upload size={18} /> Drop a bank statement</button>
              <button className="link text-sm" onClick={() => void sample()}>Try a sample file</button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Highlights">
              {[[FileText, 'CSV and PDF'], [Lock, 'Password-protected PDFs'], [BadgeCheck, 'Free, no sign-up'], [Laptop, 'Works in Chrome on desktop']].map(([Icon, t]) => {
                const I = Icon as typeof FileText;
                return <li key={t as string} className="chip text-muted"><I size={14} className="text-accent" aria-hidden />{t as string}</li>;
              })}
            </ul>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.1 }}>
            <HeroArt />
          </motion.div>
        </section>

        {/* How it works */}
        <Section id="how" eyebrow="How it works" title="Three steps, about a minute">
          <ol className="grid gap-5 md:grid-cols-3">
            {[
              [Upload, 'Drop your statement', 'A CSV or PDF from your bank. Password-protected PDFs open right in this tab.'],
              [Sparkles, 'Private AI sorts it', 'AI built into Chrome sorts every transaction on your laptop and spots recurring charges.'],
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
            {FAQ.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 font-semibold">{q}<ChevronDown size={18} className="shrink-0 text-muted transition group-open:rotate-180" aria-hidden /></summary>
                <p className="px-5 pb-5 text-muted">{a}</p>
              </details>
            ))}
          </div>
        </Section>

        <section className="wrap mt-20">
          <motion.div {...fadeUp} className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-accent px-8 py-10 text-white md:flex-row md:items-center">
            <div><h2 className="display text-3xl">See where your money goes, privately.</h2><p className="mt-2 text-white/80">No account. Nothing uploaded.</p></div>
            <Link to="/app" className="btn bg-white text-accent-dark hover:bg-paper">Open the app <ArrowRight size={18} /></Link>
          </motion.div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

const FAQ: [string, string][] = [
  ['Is it free?', 'Yes. There is no sign-up, no subscription and no ads.'],
  ['Which browsers work?', 'Chrome on a desktop or laptop computer gives you the private AI. Other browsers still get basic sorting with built-in rules and all the charts.'],
  ['Where does my file go?', 'Nowhere. It is read inside this browser tab. When you ask for a savings plan, only category totals (for example, dining per month) are sent, and you can see exactly what before you click.'],
  ['Do you store anything?', 'Only on your own laptop: the categories you corrected, so we remember them next time. You can erase that at any time with "Forget everything on this laptop".'],
  ['Which files work?', 'CSV exports from most banks and text-based PDF statements, including password-protected ones. Scanned PDFs and Excel files are not supported.'],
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

/** Abstract illustration: the statement stays inside the laptop, only "category totals" travel to the cloud. No numbers. */
function HeroArt() {
  return (
    <svg viewBox="0 0 480 360" className="h-auto w-full" role="img" aria-label="Illustration: your statement stays inside your laptop; only category totals travel to the cloud.">
      <defs>
        <linearGradient id="scr" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#f3eee4" /></linearGradient>
        <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" fill="#c76a2b" /></marker>
      </defs>
      {/* cloud */}
      <g transform="translate(300 30)">
        <path d="M30 70a28 28 0 0 1 6-55 38 38 0 0 1 72 6 26 26 0 0 1 14 49z" fill="#fbeadb" stroke="#c76a2b" strokeWidth="2" />
        <rect x="44" y="40" width="44" height="6" rx="3" fill="#c76a2b" opacity=".5" /><rect x="44" y="52" width="30" height="6" rx="3" fill="#c76a2b" opacity=".35" />
      </g>
      {/* arrow */}
      <path d="M232 168 C 280 150, 310 130, 340 108" fill="none" stroke="#c76a2b" strokeWidth="2.5" strokeDasharray="6 6" markerEnd="url(#arr)" />
      <g transform="translate(262 150) rotate(-24)"><rect x="-6" y="-16" width="132" height="26" rx="13" fill="#fff" stroke="#e6e0d3" /><text x="60" y="1" textAnchor="middle" fontSize="12" fontWeight="600" fill="#a4511a" fontFamily="Inter, sans-serif">category totals only</text></g>
      {/* laptop */}
      <rect x="40" y="130" width="220" height="150" rx="14" fill="#15221e" />
      <rect x="52" y="142" width="196" height="126" rx="6" fill="url(#scr)" />
      <path d="M20 284h260l-14 22H34z" fill="#2a3a35" />
      {/* statement sheet inside the screen */}
      <rect x="70" y="156" width="78" height="98" rx="6" fill="#fff" stroke="#e6e0d3" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="80" y={168 + i * 13} width={i % 2 ? 46 : 58} height="5" rx="2.5" fill="#d9d2c3" />)}
      {/* category bars inside the screen */}
      {[[0, 70, '#0f6b5c'], [1, 52, '#3f8f6b'], [2, 38, '#c76a2b'], [3, 24, '#4c7aa8']].map(([i, w, c]) => <rect key={i as number} x="162" y={170 + (i as number) * 20} width={w as number} height="10" rx="5" fill={c as string} />)}
      {/* lock */}
      <g transform="translate(118 240)"><circle r="16" fill="#0f6b5c" /><rect x="-6" y="-2" width="12" height="9" rx="2" fill="#fff" /><path d="M-4 -2v-3a4 4 0 0 1 8 0v3" fill="none" stroke="#fff" strokeWidth="2" /></g>
    </svg>
  );
}
