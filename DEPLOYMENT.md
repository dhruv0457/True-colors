# Deploying True Colors Shop

True Colors Shop is configured to deploy cleanly to **Cloudflare Workers**, **Vercel**, **Netlify**, **Render**, **Railway**, **Fly.io**, **Google Cloud Run**, and any **Docker / Node.js 20+** host.

## Required Environment Variables

Set these in your hosting provider's Secrets / Environment Variables dashboard (never commit secrets):

| Variable | Required | Notes |
| --- | --- | --- |
| `SHOPKEEPER_PASSCODE` | Recommended | Passcode for `/shopkeeper`. If unset, first-run setup lets you claim a passcode once. |
| `SESSION_SECRET` | Recommended | Random 32+ char string used to sign shopkeeper sessions & CSRF tokens across instances/restarts. |
| `GEMINI_API_KEY` | Optional | Enables AI semantic & voice smart search (`/api/smart-search`). Standard keyword search works without it. |
| `NEXT_PUBLIC_SITE_URL` | Optional | Your custom domain (e.g. `https://truecolors.in`). Auto-detected on Cloudflare, Vercel, Netlify, Render & Railway. |
| `ALLOWED_ORIGINS` | Optional | Comma-separated extra origins if serving from multiple domains (e.g. `https://truecolors.in,https://www.truecolors.in`). |

> **Firebase Auth Custom Domains:** After attaching a custom domain on any host, add that domain to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works on your live URL.

---

## 1. Cloudflare Workers (Recommended Edge Deploy)

Uses `@opennextjs/cloudflare` + `wrangler.jsonc` + `open-next.config.ts`.

```bash
# Install dependencies (Node 20+)
npm install

# Set production secrets in Cloudflare
npx wrangler secret put SHOPKEEPER_PASSCODE
npx wrangler secret put SESSION_SECRET
npx wrangler secret put GEMINI_API_KEY

# Build & deploy to Cloudflare Workers
npm run cf:deploy
```

- **Local Cloudflare Workers preview:** `npm run cf:preview`
- **Cloudflare Git Integration:** Set Build command to `npm run cf:build` and Deploy command to `npx wrangler deploy`.

---

## 2. Vercel

Connect your Git repository in Vercel (auto-detected via `vercel.json`, pinned to `bom1` Mumbai), add the environment variables above, and deploy.

---

## 3. Netlify

Connect your Git repository in Netlify (configured via `netlify.toml` with `@netlify/plugin-nextjs`), add the environment variables above, and deploy.

---

## 4. Render / Railway / Fly.io / Google Cloud Run / Docker

- **Render:** Use `render.yaml` Blueprint or connect the repo with `npm install && npm run build` and `npm run start`.
- **Railway:** Connects directly using `railway.json` and the production `Dockerfile`.
- **Fly.io:** Run `fly launch --copy-config` (uses `fly.toml`, Mumbai `bom` region) and set secrets with `fly secrets set SHOPKEEPER_PASSCODE=... SESSION_SECRET=...`.
- **Docker / Cloud Run / VPS:**
  ```bash
  docker build -t true-colors-shop .
  docker run -p 3000:3000 \
    -e SHOPKEEPER_PASSCODE="your-passcode" \
    -e SESSION_SECRET="your-random-secret" \
    -e NEXT_PUBLIC_SITE_URL="https://truecolors.in" \
    true-colors-shop
  ```

Health probe endpoint on all hosts: `GET /api/health`
