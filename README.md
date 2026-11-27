# Ledger Zero

**An AI money coach that never sees your transactions: your bank statement is sorted by Gemini Nano inside your own Chrome, and only anonymous category totals ever reach the cloud.**

## Why it matters

A bank statement is the most revealing file most people own, yet budgeting help usually starts with uploading it. Ledger Zero keeps every transaction on your laptop and still gives you an AI-written savings plan. You can check exactly what leaves your browser before you click.

## Try it

Live: **https://ledgerzero-09.web.app** (no login, free)

Source code: https://github.com/wastecopilot/ledger-zero

30-second test on desktop Chrome:

1. Open the link and click **Try a sample file**. There are two made-up statements: a rupee (INR) one and a dollar (USD) one. The app picks rupees when your browser is set to en-IN or the India time zone, dollars otherwise; the link under the button switches to the other.
2. Click **Analyze my statement**. The dashboard opens at once; Gemini Nano sorts the remaining shops live, on your laptop.
3. Scroll to **Your savings plan**, click **See exactly what** to read the request, then **Get my savings plan**.
4. Open **Under the hood** to see every AI call with where it ran (laptop or cloud), its latency and the bytes sent.

No on-device model on your machine? The app switches to Basic mode automatically (built-in rules), and the cloud savings plan still works.

## How it uses Firebase AI Logic

| What | Where (file, function) |
|---|---|
| App init, App Check before any AI call (debug provider in development, reCAPTCHA Enterprise or v3 in production), `getAI` with `GoogleAIBackend` | `src/ai/firebase.ts`: `getFirebase()`, `initAppCheckAtStart()` |
| On-device model: `getGenerativeModel` with `InferenceMode.ONLY_ON_DEVICE`, `onDeviceParams.createOptions` (English text in/out), JSON `responseConstraint` (`SORT_SCHEMA`) | `src/ai/firebase.ts`: `getLocalModel()` |
| On-device call, refuses any result whose `inferenceSource` is not `ON_DEVICE` | `src/ai/run.ts`: `runLocal()` |
| Sorting shops in small batches, merchant labels (name, UPI handle, note) | `src/ai/categorize.ts`: `prepareSort()`, `classifyMerchants()` |
| Model availability, one-time download on a click, warm-up | `src/ai/device.ts`: `checkDevice()`, `prepareDevice()` (`initializeDeviceModel`), `warmUp()` |
| Cloud model: `InferenceMode.ONLY_IN_CLOUD`, system instruction, structured JSON output via `Schema` | `src/ai/firebase.ts`: `getCloudModel()`; `src/ai/coach.ts`: `generatePlan()`, `askCoach()` |
| Payload guard runs right before every cloud call; one retry for 429/503 | `src/ai/run.ts`: `runCloud()`; `src/core/packet.ts`: `validatePacket()` |
| Remote Config keys `cloud_model`, `cloud_enabled` (kill switch), `categories_version`, `coach_prompt_version` with in-code defaults | `src/ai/remoteConfig.ts`: `loadRuntimeConfig()` |

The default cloud model is set in `DEFAULT_CLOUD_MODEL` (`src/ai/firebase.ts`) and can be changed with the Remote Config key `cloud_model`.

## What leaves your browser

Only when you click **Get my savings plan** or **Ask**, and only this packet (built by `buildPacket()` in `src/core/packet.ts` and checked by `validatePacket()`): currency, months covered, days covered, a short-statement flag, average monthly income and spend, savings rate, average monthly spend per fixed category, monthly spend and income per calendar month, subscription count and monthly total, your optional goal, and an optional question (max 300 characters, blocked if it contains 8+ consecutive digits or a shop name from your statement). Amounts are whole numbers. No merchants, dates, descriptions or individual amounts.

Example, generated from the bundled synthetic dollar sample file (602 bytes):

```json
{"v":1,"currency":"USD","monthCount":2.8,"periodDays":86,"shortStatement":false,
 "avgMonthlyIncome":6052,"avgMonthlySpend":5133,"savingsRatePct":15.18,
 "categoryMonthlyAvg":{"Groceries":701,"Dining":515,"Transport":501,"Shopping":615,"Subscriptions":94,
   "Housing":1540,"Utilities":182,"Health":121,"Entertainment":26,"Travel":195,"Fees":13,"Other":631},
 "monthly":[{"month":"2025-01","spend":4559,"income":5700},{"month":"2025-02","spend":4864,"income":5700},
   {"month":"2025-03","spend":5080,"income":5700}],
 "subscriptions":{"count":8,"monthlyTotal":202},"goal":{"monthlySavingsTarget":500,"purchase":null}}
```

The fixed instructions and answer format sent with it contain nothing about you. The app shows the full request before you send it.

## Run it yourself

1. Node.js 20.19+ or 22.12+ (developed on Node 24), then `npm install`.
2. Create a Firebase project on the free Spark plan. In the console open **AI Logic**, click **Get started** and choose the **Gemini Developer API**.
3. Register a **Web app** (Project settings > Your apps) and copy its config.
4. `cp .env.example .env.local` and fill in the six `VITE_FIREBASE_*` values.
5. Desktop Chrome with the built-in model: open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set **Enabled**, relaunch.
6. `npm run dev`, open http://localhost:5173, copy the **App Check debug token** printed in the browser console, add it in Firebase console > **Security > App Check > Apps > Manage debug tokens**, and put it in `.env.local` as `VITE_APPCHECK_DEBUG_TOKEN`. Restart `npm run dev`.
7. Deploy (optional): register a reCAPTCHA key for your domain in App Check, set `VITE_RECAPTCHA_SITE_KEY`, run `npx firebase-tools login`, then `npm run deploy`. `npm run deploy:dry` runs every check without deploying.

More detail: [SETUP.md](SETUP.md).

## Tests

- `npm test` runs the unit tests (CSV layouts, PDF readers, UPI rules, payload guard, exports, on-device counters).
- `npm run check:pdf -- test-fixtures/pdf-layout-fixture/test-bank-summary-style-open.pdf` runs the PDF reader in Node on a fictional statement and prints only counts and PASS/FAIL. For protected files set `PDF_PASSWORD` (the fictional fixtures use `test1234`).
- `npm run check:repo` and `npm run check:dist` check that no secrets, private files or the debug token are committed or shipped.

## Supported files and honest limits

- Currency is detected from the file (₹, INR, Rs or Indian digit grouping means rupees; otherwise dollars) and can be changed on the Review step. Questions are answered in the statement's currency; a question that names a different currency is not sent and the app asks you to use the statement's currency.

- CSV exports with a date, description and amount (or money out / money in) column, and text-based PDF statements, including password-protected ones. Everything is parsed in your browser.
- The PDF reader needs a running-balance column to place and verify rows. Scanned PDFs and spreadsheet files (.xlsx) are not supported.
- Person-to-person UPI payments with shortened names are hard to tell apart from small shops.
- On-device AI is English-only and runs in desktop Chrome on supported hardware (about 22 GB free disk; a GPU with more than 4 GB VRAM, or 16 GB RAM and 4+ cores). Elsewhere Basic mode runs automatically and the cloud coach still works.
- Not financial advice.

## License

Apache-2.0. See [LICENSE](LICENSE).
