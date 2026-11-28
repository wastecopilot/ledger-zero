# Ledger Zero: Devpost submission

## Project name

Ledger Zero

## Tagline

An AI money coach that never sees your transactions.

## Value proposition

Personal money coaching without handing your bank statement to anyone. Your transactions are sorted on your own laptop, and the cloud only ever sees anonymous category totals that you can read before sending.

## Links

Live app: https://ledgerzero-09.web.app
Source code: https://github.com/wastecopilot/ledger-zero

## Platform

Web (desktop Chrome)

## The problem

Getting help with money usually starts with uploading a bank statement, the most revealing file most people have. Some people who would benefit from budgeting help are not comfortable handing that file to a server.

In India, where UPI is the everyday way to pay, a statement shows exactly who you pay, how often and how much. Many budgeting and statement-analysis tools ask you to upload the whole file, so some people never try them. Ledger Zero is for anyone who has a bank statement as a CSV or PDF, wants a savings plan, and does not want to upload it. We built and tested the readers on an Indian bank PDF layout and on common US-style CSV exports.

## What it does

You drop a bank statement (CSV or text PDF, including password-protected PDFs). It is read inside the browser tab. Built-in rules sort the shops they recognise, and Gemini Nano, the model built into Chrome, sorts the rest on the laptop while the dashboard updates live. You see spending by category, month by month, recurring charges with their yearly cost and an editable transaction list. When you ask for a savings plan, the app sends only anonymous category totals, shows you that exact request first, and Gemini in the cloud writes a plan with concrete moves and a four-week schedule. You can also ask a question such as whether you can afford a trip.

Once the page is loaded, reading a CSV and sorting run on the device with no internet connection; only the savings plan and questions need the cloud. A privacy chip at the top always shows what has left your laptop: "Private · nothing uploaded" at first, and "Private · only totals shared" after you ask for a plan.

## How we use Firebase AI Logic

Hybrid here means two inference modes from one SDK, chosen per task by how sensitive the data is. Sorting sees shop names, so it runs only on the device. Coaching sees only anonymous totals, so it runs in the cloud. We deliberately do not let sorting fall back to the cloud, because shop names would then leave the laptop. When the on-device model is not available, the app drops to rules-only Basic mode instead and says so, while the coach still works in the cloud.

- Sorting uses `getGenerativeModel` with `InferenceMode.ONLY_ON_DEVICE`, English `createOptions` and a JSON `responseConstraint` with the fixed category list (`src/ai/firebase.ts`, `getLocalModel`). It throws rather than falling back to the cloud.
- Every result is checked: `runLocal` (`src/ai/run.ts`) refuses any answer whose `inferenceSource` is not on-device, and every call is shown in a routing log.
- The one-time model download starts only from a click via `initializeDeviceModel` (`src/ai/device.ts`).
- Coaching uses `InferenceMode.ONLY_IN_CLOUD` with a system instruction and a structured `Schema` (`src/ai/coach.ts`). A payload guard (`validatePacket`) runs immediately before every cloud call and only allows fixed category names, whole-number amounts, month labels, counts and goal numbers.
- App Check protects the project (debug provider in development, reCAPTCHA Enterprise in production). Remote Config holds the cloud model name and a kill switch. Everything runs on the free Spark plan with the Gemini Developer API.

## How we built it

Vite, React and TypeScript, with pure TypeScript modules for parsing, rules, recurring-charge detection, aggregation and the payload guard. PDFs are read with pdf.js in the browser, using two readers: one that follows table headers, and one that works from positions and the running balance when a statement has no header words. Results are verified against the running balance and the statement summary. Remembered categories and corrections live in IndexedDB on the laptop. Exports (.xlsx spreadsheet and CSV) are built in the browser.

## Challenges

The on-device model is small and works best with short prompts, so we sort only shops the rules cannot place, in small batches, with names, UPI handles and notes as context, and remember answers so nothing is sent twice. Bank PDFs vary a lot; one real layout had no header words in its text at all, which led to the header-free reader. Proving privacy instead of claiming it shaped the routing log, the exact-request viewer and the payload guard.

## What we are proud of

The dashboard opens immediately and fills in as the on-device model works, and the only cloud request is one the user can read in full before sending. On the bundled dollar sample (239 transactions), rules place 203 before any AI is involved, and Gemini Nano handles the ambiguous rest. The built-in self-test on the Under the hood page (40 labelled shops, Gemini Nano with no rules pre-pass) measured 92.5% accuracy (37 of 40) and about 1.9 seconds per shop on our test laptop. In the demo, sorting sent 0 bytes off the laptop, and the savings plan request carried 538 bytes of category totals, both visible in the routing log.

## What we learned

Hybrid inference works best when each side gets a clear job: the laptop handles everything personal, the cloud handles reasoning over a small, checkable summary. Clear fallbacks (Basic mode, a kill switch, plain error messages) matter as much as the AI itself.

## What is next

More statement layouts, plan drafting on the device when the cloud is unavailable, multi-account views and a shareable privacy report.

## Built with

Firebase AI Logic (Gemini Nano on-device, Gemini Developer API in the cloud), Firebase App Check, Firebase Remote Config, Firebase Hosting, Chrome built-in AI, React, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, pdf.js, PapaParse, idb, ExcelJS, Vitest.

## Testing instructions for judges

Live URL: https://ledgerzero-09.web.app (no login)

Source code: https://github.com/wastecopilot/ledger-zero

1. Open the link in desktop Chrome.
2. Click **Try a sample file** (made-up data: a rupee statement if your browser is set to India, a dollar statement otherwise; the link below it switches), then press **Analyze my statement**.
3. Watch the banner: Gemini Nano sorts the remaining shops on your laptop and the charts update.
4. In **Your savings plan**, click **See exactly what**, then **Get my savings plan**.
5. Open **Under the hood** to see each step, where it ran and how many bytes left the browser.

Expected: the dashboard appears right away; the plan arrives in a few seconds with concrete monthly amounts. If Chrome's on-device model is not available on your machine, the app uses Basic mode (rules only) automatically and says so; the savings plan still works.

Gemini Nano needs desktop Chrome on supported hardware. If the page says the on-device model has to be downloaded, click Download and analyze (the first download can take a few minutes) or choose Basic mode. The Check device button on Under the hood shows the model status. Without the model everything else still works, and the demo video shows the on-device step. If the cloud is busy, press Try again.

## Known limits

The PDF reader needs a running-balance column, and scanned PDFs and spreadsheet files (.xlsx) are not supported. Short person-to-person UPI names are hard to classify. On-device AI is English-only and needs desktop Chrome on supported hardware. Not financial advice.
