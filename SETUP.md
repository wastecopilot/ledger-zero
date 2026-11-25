# Setup

Ledger Zero needs a free Firebase project (Spark plan, no billing) and desktop Chrome with the built-in AI enabled.

## 1. Create the Firebase project

1. Open <https://console.firebase.google.com> and click **Create a project**. Stay on the **Spark** (free) plan. Do not add a billing account.
2. In the left menu open **Build > AI Logic** and click **Get started**.
3. Choose **Gemini Developer API** and enable it. (Do not choose Vertex AI; it needs billing.)
4. Go to **Project settings** (gear icon) > **General** > **Your apps** > click the **Web** icon (`</>`), give the app a nickname and register it. Skip Firebase Hosting.
5. Copy the six values from the `firebaseConfig` snippet into a new file `.env.local` in this folder (copy `.env.example`):

```
VITE_FIREBASE_API_KEY=...            # apiKey
VITE_FIREBASE_AUTH_DOMAIN=...        # authDomain
VITE_FIREBASE_PROJECT_ID=...         # projectId
VITE_FIREBASE_STORAGE_BUCKET=...     # storageBucket
VITE_FIREBASE_MESSAGING_SENDER_ID=...# messagingSenderId
VITE_FIREBASE_APP_ID=...             # appId
```

`.env.local` is git-ignored. Never commit it.

## 2. Turn on Chrome's built-in AI

1. Use **desktop Chrome 139 or newer**.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, and click **Relaunch**.
3. Hardware: about 22 GB free disk, and either a GPU with more than 4 GB VRAM or 16 GB RAM with 4+ CPU cores.

## 3. App Check (required for AI Logic)

1. Run `npm install` then `npm run dev` and open <http://localhost:5173>.
2. Open the browser console (F12). In dev, App Check starts when the page loads and prints `App Check debug token: xxxxxxxx-...` (leave `VITE_APPCHECK_DEBUG_TOKEN` empty the first time). Copy that token. If a warning appears instead, it shows the real error.
3. In the Firebase console go to **Build > App Check > Apps**, select your web app, open the menu (three dots) > **Manage debug tokens** > **Add debug token**, paste it, and save.
4. Put it in `.env.local`:

```
VITE_APPCHECK_DEBUG_TOKEN=xxxxxxxx-xxxx-...
```

5. Restart `npm run dev`.

For a hosted deployment, register a reCAPTCHA Enterprise key for your domain in App Check and set `VITE_RECAPTCHA_SITE_KEY` instead. Never ship a debug token.

## 4. Optional: Remote Config

In **Build > Remote Config** you may add `cloud_model` (string), `cloud_enabled` (boolean kill switch), `categories_version` and `coach_prompt_version`. If you add none, in-code defaults are used.

## 5. Check it works

1. Open <http://localhost:5173/lab>, click **Prepare on-device AI** (the model downloads once), then **Run self-test**.
2. On the home page, click **Use a sample statement file** and follow the prompts.
