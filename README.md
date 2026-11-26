# Ledger Zero

**An AI money coach that never sees your transactions.**

Drop a bank statement: a CSV or a text-based PDF (password-protected PDFs work too). Gemini Nano, built into your own Chrome and driven through the Firebase AI Logic hybrid SDK, sorts every transaction and finds recurring charges on your laptop. Only anonymous category totals (for example "Dining: $412 a month") can go to Gemini in the cloud, and only when you click send. Built for #BuildHybridAI 2026.

## Features

- Statement import parsed entirely in your browser: CSV (Chase, Bank of America, Capital One, Indian bank layouts and generic Date/Description/Amount or Debit/Credit files) and text-based PDF statements, including password-protected ones (password stays in the tab).
- PDF checks: every row is checked against the running balance and, when present, the statement summary.
- Indian UPI narrations are reduced to the merchant name, and USD, INR, EUR and GBP are supported (auto-detected, adjustable).
- On-device sorting, recurring-charge detection, dashboard, privacy meter and a cloud coach that sees only totals.

## Judge quickstart

1. `npm install`
2. Add your Firebase keys to `.env.local` (see [SETUP.md](SETUP.md)).
3. `npm run dev`, then open <http://localhost:5173/under-the-hood> in desktop Chrome 139+. This page has the hybrid proof: click **Prepare on-device AI**, then **Run self-test**, and see the routing log, privacy counters, config/App Check status and the exact request viewer. (`/lab` redirects here.)
4. Open <http://localhost:5173/app>, click **Try a sample file** (a synthetic CSV, processed like any upload), then **Analyze my statement**. The "Private · nothing uploaded" chip shows live counters; transactions uploaded stays at 0.
5. Click **Get my savings plan**. "See exactly what" shows the request first: about half a kilobyte of totals, plus fixed instructions that contain nothing about you. Then check the Network tab: no transaction data in any request.

## Pages

| Route | What it is |
|---|---|
| `/` | Product landing page: how it works, privacy, FAQ |
| `/app` | The workspace: upload, review, analyse, dashboard, savings plan |
| `/under-the-hood` (alias `/lab`) | Proof for judges: hybrid routing diagram, routing log, counters, self-test lab, request viewer, device and Firebase status |

## Hardware (on-device model)

About 22 GB free disk, and either a GPU with more than 4 GB VRAM or 16 GB RAM with 4+ CPU cores. Without it the app falls back to rules-only sorting with a banner, still with no upload.

## Environment variables

| Variable | Purpose |
|---|---|
| `VITE_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` | Firebase web config |
| `VITE_APPCHECK_DEBUG_TOKEN` | Dev only: App Check debug token |
| `VITE_RECAPTCHA_SITE_KEY` | Hosted: reCAPTCHA Enterprise key for App Check |
| `VITE_REPO_URL` | Optional: repository link shown in the footer |

Missing keys show a setup screen; local analytics and rules sorting still work.

## Architecture

```mermaid
flowchart LR
  subgraph Laptop["Your laptop (browser tab) - privacy boundary"]
    CSV[Statement CSV] --> P[Parser + rules]
    P --> N["Gemini Nano via Firebase AI Logic<br/>ONLY_ON_DEVICE"]
    N --> T[Sorted transactions<br/>IndexedDB cache]
    T --> A[Aggregator -> CloudPacket]
    A --> G{Payload guard}
  end
  G -- "anonymous category totals only" --> C["Gemini in the cloud via Firebase AI Logic<br/>ONLY_IN_CLOUD + App Check"]
  C --> Plan[Savings plan / answers]
```

## How Firebase AI Logic is used

| What | Where |
|---|---|
| `initializeApp`, App Check (debug token or reCAPTCHA Enterprise), `getAI` with `GoogleAIBackend` | [src/ai/firebase.ts](src/ai/firebase.ts) |
| On-device model, `InferenceMode.ONLY_ON_DEVICE`, `onDeviceParams.createOptions` (English text in/out), `responseConstraint` JSON schema | [src/ai/firebase.ts](src/ai/firebase.ts), [src/ai/categorize.ts](src/ai/categorize.ts) |
| `initializeDeviceModel()` on a user click, availability check | [src/ai/device.ts](src/ai/device.ts) |
| Cloud model, `InferenceMode.ONLY_IN_CLOUD`, structured JSON output via `Schema` | [src/ai/firebase.ts](src/ai/firebase.ts), [src/ai/coach.ts](src/ai/coach.ts) |
| `inferenceSource` read after every call and logged | [src/ai/run.ts](src/ai/run.ts), [src/ai/routingLog.ts](src/ai/routingLog.ts) |
| Remote Config: `cloud_model`, `cloud_enabled` kill switch (defaults in code) | [src/ai/remoteConfig.ts](src/ai/remoteConfig.ts) |

Cloud model default: `gemini-3.5-flash-lite` (stable, free tier, no billing), overridable via Remote Config `cloud_model`.

## Payload guard

`validatePacket` in [src/core/packet.ts](src/core/packet.ts) runs inside `runCloud`, right before every cloud call. It is a strict whitelist: exact field names, category names from the fixed list, numbers rounded to cents, `YYYY-MM` month labels, counts, goal numbers, and one optional question (max 300 chars, rejected if it has 8+ consecutive digits or any merchant from the loaded statement). Anything else throws and nothing is sent. Tests: `npm test`.

## Limitations

- Chrome desktop only for on-device AI; others get rules-only sorting.
- On-device model accuracy varies; fix any row by hand (remembered locally).
- Supports CSV and text-based PDF statements (including password-protected ones), all parsed in your browser. Scanned (image) PDFs and Excel files are not supported, and there are no bank connections.
- PDF parsing targets table layouts with a header row (date, details, debit, credit, balance); unusual layouts show a message suggesting CSV.
- Not financial advice.

## What was built during the contest

Everything in this repository: CSV parsing, merchant normalizer, rules engine, recurring detector, on-device categorizer, payload guard, Lab self-test, dashboard, cloud coach and docs.

## Scripts

`npm run dev`, `npm run build`, `npm run typecheck`, `npm test`, `npm run gen-sample` (regenerates `public/sample-statement.csv`).

License: Apache-2.0.
