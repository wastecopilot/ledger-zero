# Video script (target 2:40, hard limit 2:45)

Prep: Chrome with on-device AI already prepared, DevTools closed, `/lab` self-test already run once, window at 1440x900.

| Time | Shot | Voice-over |
|---|---|---|
| 0:00-0:12 | Landing page, tagline | "Budgeting apps want your bank statement. Ledger Zero is an AI money coach that never sees your transactions." |
| 0:12-0:30 | The three "how it works" steps | "Your laptop sorts. Only anonymous totals can leave, and only when you click." |
| 0:30-0:50 | `/lab`: Check device, then Run self-test, accuracy and ms table | "Gemini Nano runs inside Chrome through Firebase AI Logic. Here is its accuracy and speed on this laptop, with no rules shortcut." |
| 0:50-1:15 | Back home: drop a statement CSV (or "Use a sample statement file", say it is synthetic), Sort on this laptop, live progress | "Rules handle the obvious merchants. The on-device model sorts the rest, ONLY_ON_DEVICE, so it can never fall back to the cloud." |
| 1:15-1:40 | Dashboard: cards, category donut, subscriptions with yearly cost, fix a category inline | "Recurring charges and yearly cost. Corrections are remembered locally." |
| 1:40-1:55 | Privacy Meter close-up, open Routing log (Laptop badges, latency) | "Transactions uploaded: zero. Every call is logged with where it ran." |
| 1:55-2:15 | **Airplane-mode moment**: turn on airplane mode, load another file, it still sorts; coach shows the offline state | "No connection, and sorting still works. Only the plan needs the network." |
| 2:15-2:30 | Airplane mode off. Show "What the cloud will see" packet, click Send these totals to Gemini, plan appears with Cloud badge | "This anonymous packet is the only thing that leaves. Gemini returns a plan with dollar amounts." |
| 2:30-2:40 | **Network-tab proof**: DevTools > Network, filter for the AI request, show payload: category totals only, no merchants or dates | "Open the Network tab: no transactions, just totals." |
| 2:40-2:45 | Logo and repo URL | "Ledger Zero. Your money, coached, never exposed." |
