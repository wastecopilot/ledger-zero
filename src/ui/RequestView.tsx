import { requestParts, type CloudRequest } from '../ai/run';
import type { CloudPacket } from '../core/packet';
import { kb } from './format';

const Block = ({ title, note, body }: { title: string; note?: string; body: string }) => (
  <div>
    <p className="text-sm font-semibold">{title}{note && <span className="ml-2 font-normal text-muted">{note}</span>}</p>
    <pre className="num mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-paper p-3 text-xs leading-relaxed" tabIndex={0}>{body}</pre>
  </div>
);

/** Prints everything that leaves the browser for one request: your totals and the fixed text around them. */
export function RequestView({ req, packet }: { req: CloudRequest; packet: CloudPacket }) {
  const p = requestParts(req, packet);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-accent-soft p-3"><p className="text-xs font-semibold text-accent-dark">Your totals</p><p className="display num text-2xl">{kb(p.dataBytes)}</p></div>
        <div className="rounded-xl bg-paper-2 p-3"><p className="text-xs font-semibold text-muted">Fixed instructions and answer format</p><p className="display num text-2xl">{kb(p.fixedBytes)}</p><p className="text-xs text-muted">No data about you</p></div>
      </div>
      <Block title="Your totals" note="the only part that is about you" body={JSON.stringify(packet, null, 2)} />
      <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold">Show the exact full request ({kb(p.totalBytes)})</summary>
        <div className="mt-3 space-y-3">
          <Block title="Coach instructions" note="same for everyone" body={p.system} />
          <Block title="Message text" note="fixed wording plus your totals" body={p.prompt} />
          <Block title="Answer format" note="same for everyone" body={JSON.stringify(JSON.parse(p.schemaJson), null, 2)} />
        </div>
      </details>
    </div>
  );
}
