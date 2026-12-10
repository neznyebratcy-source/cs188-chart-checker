// Blindata AI proxy: a Cloudflare Worker that lets the public web page use Claude
// without putting an API key in the page. The key lives in the Worker's secret
// ANTHROPIC_API_KEY and never reaches the browser.
//
// The page sends the same body as the Claude Messages API. The Worker fixes the
// model and caps the answer length, so the page cannot be used for anything bigger.
// Protection against abuse: the allowed-origin list, a per-visitor request limit,
// and (most important) a monthly spending limit set in the Anthropic console.

const MODEL = 'claude-sonnet-5-5';
const MAX_TOKENS = 1500;
const MAX_BODY_BYTES = 8 * 1024 * 1024;       // images are sent inside the body
const LIMIT_PER_WINDOW = 40;                  // requests per visitor per window
const WINDOW_MS = 10 * 60 * 1000;             // 10 minutes
const ALLOWED_ORIGINS = [
  'https://ucla-cs188-fall26.github.io',
  'http://127.0.0.1:8770', 'http://localhost:8770', // local testing with python -m http.server 8770
];

const hits = new Map(); // best effort: counts live per Worker instance

function cors(origin) {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    'vary': 'origin',
  };
}

function reply(status, data, origin) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors(origin) } });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'POST') return reply(405, { error: 'POST only' }, origin);
    if (!env.ANTHROPIC_API_KEY) return reply(500, { error: 'The server has no API key yet' }, origin);

    const visitor = request.headers.get('cf-connecting-ip') || 'unknown';
    const now = Date.now();
    const recent = (hits.get(visitor) || []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= LIMIT_PER_WINDOW) return reply(429, { error: 'Too many requests, try again in a few minutes' }, origin);
    recent.push(now);
    hits.set(visitor, recent);

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return reply(413, { error: 'Request too large' }, origin);
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: 'Bad JSON' }, origin); }
    if (!Array.isArray(body.messages) || !body.messages.length) return reply(400, { error: 'messages required' }, origin);

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS), messages: body.messages }),
    });
    return new Response(await upstream.text(), { status: upstream.status, headers: { 'content-type': 'application/json', ...cors(origin) } });
  },
};
