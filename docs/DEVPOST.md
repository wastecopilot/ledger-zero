## Inspiration

Budgeting apps ask you to hand over the most revealing file you own: a bank statement. Every coin you spent, where, and when. We wanted the benefit of an AI money coach without the trade. If the model that reads your transactions lives inside your own browser, the cloud never has to.

## What it does

Ledger Zero is a Chrome web app with the tagline "An AI money coach that never sees your transactions." You drop a bank CSV. Gemini Nano, built into Chrome, sorts every transaction into fourteen categories and spots recurring charges, so you see subscriptions with monthly and yearly cost. A sticky Privacy Meter shows live counters: transactions in the file, sorted on this laptop, transactions uploaded (always 0), bytes sent to the cloud, and cloud calls. When you want advice, you see the exact anonymous packet, such as "Dining: $412 a month": about half a kilobyte of totals, plus fixed instructions that contain nothing about you. You click to send it to Gemini in the cloud. You get a savings plan with dollar amounts and a 30-day schedule, and you can ask questions like "Can I afford a $1,200 trip in March?"

## How we use Firebase AI Logic

Everything runs through the Firebase AI Logic hybrid SDK. Sorting uses InferenceMode.ONLY_ON_DEVICE with structured JSON output, so it throws rather than ever falling back to the cloud. Coaching uses InferenceMode.ONLY_IN_CLOUD with a Gemini Flash-Lite model and a response schema. We read inferenceSource after every call and show it in a routing log. App Check protects the project, Remote Config provides the model name and a kill switch, and the whole thing runs on the free Spark plan.

## Challenges

On-device models are small and single-turn, so we sort only merchants our rules cannot place, in batches of about twenty, validating every answer against an enum and halving batches on failure. The harder challenge was proving privacy rather than claiming it. A single payload guard validates every outbound packet against a strict whitelist and blocks questions that contain long numbers or merchants from your statement. We also built a Lab page that measures real accuracy and speed on the user's own hardware.

## Impact

People who most need budgeting help are often the least comfortable sharing their financial data. A coach that works from totals lets them see where money leaks, notably forgotten subscriptions, without trusting a third party with their history.

## What's next

More statement formats, offline plan drafting with the on-device model, multi-account views, and a shareable privacy report so anyone can verify what left their machine.
