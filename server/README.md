# Blindata AI server (Cloudflare Worker)

Lets the public web page (GitHub Pages) use Claude without an account and
without putting an API key in the page. The key is stored as a secret in the
Worker and never reaches the browser.

## Current setup

The Worker is deployed as `blindata-ai` at `https://blindata-ai.koldubaevamaria.workers.dev`
(Masha's Cloudflare account), and `web/app.html` points to it through `AI_PROXY_URL`.
To change the code, edit `worker.js` here and paste it into the Worker's code editor
in the Cloudflare dashboard (Workers & Pages → blindata-ai → Edit code → Deploy).

## Set it up from scratch (about 10 minutes, free plan is enough)

1. Create a Claude API key at console.anthropic.com → API Keys. In Billing,
   set a monthly spending limit (for example $10): this is the real protection.
2. Sign in at dash.cloudflare.com (free account).
3. Workers & Pages → Create → Create Worker → name it `blindata-ai` → Deploy.
4. Edit code → delete everything → paste all of `worker.js` → Deploy.
5. Worker → Settings → Variables and Secrets → Add → type **Secret**,
   name `ANTHROPIC_API_KEY`, value: the key → Save.
6. Copy the Worker's address, like `https://blindata-ai.NAME.workers.dev`.
7. Put it in `web/app.html`: `const AI_PROXY_URL = 'https://blindata-ai.NAME.workers.dev';`
   then run `node web/build.js` and push. The page's AI parts then work for everyone.

## What it allows

- Only requests from `https://ucla-cs188-fall26.github.io` (and localhost:8770 for testing).
- Only the Claude Messages API, model fixed to `claude-sonnet-5-5`, answers capped at 1500 tokens.
- About 40 requests per visitor per 10 minutes (best effort).

The origin check stops other websites from using it in a browser, but a
determined person could still call it directly, so keep the spending limit on.
