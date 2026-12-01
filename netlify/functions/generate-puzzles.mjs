// Fresh Puzzles for Puzzle Peaks on Netlify.
// The page POSTs {camp, count} here; this asks Claude for new kid-friendly
// puzzles and returns {puzzles: [...]}. The page checks every puzzle again
// before showing it.
//
// Netlify settings (Site configuration → Environment variables):
//   ANTHROPIC_API_KEY  required
//   CLAUDE_MODEL       optional, defaults to claude-haiku-5-5 (fast enough for
//                      Netlify's ~10 s function limit)

const CAMPS = {
  1: { name: 'Meadow', ages: '6-7', theme: 'everyday riddles and rhymes' },
  2: { name: 'Forest', ages: '7-8', theme: 'wordplay and finish-the-rhyme' },
  3: { name: 'River', ages: '8-10', theme: 'spelling, anagrams and word puzzles' },
  4: { name: 'Cliffs', ages: '10-11', theme: 'sequences and lateral thinking' },
  5: { name: 'Summit', ages: '11-12', theme: 'codes and multi-step logic' },
};
const MAX_COUNT = 3;
const TIMEOUT_MS = 8500;
const RATE_MAX = 60;            // requests per IP per hour (best effort, per instance)
const RATE_WINDOW = 60 * 60 * 1000;
const hits = new Map();

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW);
  list.push(now); hits.set(ip, list);
  return list.length > RATE_MAX;
}

function promptFor(camp, count) {
  return `You write puzzles for a children's puzzle game called Puzzle Peaks.
Write exactly ${count} NEW, original, kind, age-appropriate puzzles for children aged ${camp.ages} in the "${camp.name}" camp, whose theme is ${camp.theme}.
Every puzzle must have exactly one clearly correct answer a child could reasonably reach. No scary, violent or sad content.
Mix these types: "riddle" (the child types a short answer of 1-3 words) and "choice" (4 options, exactly one correct).
Reply with ONLY a JSON array, no other text. Each item is shaped like:
{"type":"riddle","prompt":"...","answers":["main answer","other accepted spelling"],"hints":["gentle hint","stronger hint","almost-gives-it-away hint"],"explanation":"one or two sentences explaining the answer"}
or
{"type":"choice","prompt":"...","options":["A","B","C","D"],"answers":["the correct option, copied exactly"],"hints":["...","...","..."],"explanation":"..."}`;
}

function parseArray(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { const v = JSON.parse(t); if (Array.isArray(v)) return v; } catch {}
  const a = t.indexOf('['), b = t.lastIndexOf(']');
  if (a >= 0 && b > a) { try { const v = JSON.parse(t.slice(a, b + 1)); if (Array.isArray(v)) return v; } catch {} }
  return null;
}

const isStr = v => typeof v === 'string' && v.trim().length > 0;
function looksValid(q) {
  if (!q || typeof q !== 'object' || !isStr(q.prompt) || !Array.isArray(q.answers) || !q.answers.some(isStr)) return false;
  if (q.type === 'choice') return Array.isArray(q.options) && q.options.filter(isStr).length >= 2;
  return true;
}

export default async (req, context) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  const ip = (context && context.ip) || req.headers.get('x-nf-client-connection-ip') || 'unknown';
  if (limited(ip)) return json(429, { error: 'Lots of puzzles made already! Try again in a little while.' });

  let body = {};
  try { body = await req.json(); } catch { return json(400, { error: 'Invalid request' }); }
  const camp = CAMPS[Number(body.camp)];
  if (!camp) return json(400, { error: 'Invalid camp' });
  const count = Math.min(Math.max(Number(body.count) || MAX_COUNT, 1), MAX_COUNT);

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json(500, { error: "Fresh puzzles aren't set up yet. Ask a grown-up to add ANTHROPIC_API_KEY in Netlify." });

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.CLAUDE_MODEL || 'claude-haiku-5-5',
        max_tokens: 300 * count + 300,
        messages: [{ role: 'user', content: promptFor(camp, count) }],
      }),
    });
    if (!res.ok) {
      console.error('Anthropic API error', res.status, await res.text().catch(() => ''));
      const msg = res.status === 401 || res.status === 403 ? "The AI key isn't working. Ask a grown-up to check ANTHROPIC_API_KEY in Netlify."
        : res.status === 404 ? 'The AI model name isn\'t recognised. Ask a grown-up to check CLAUDE_MODEL in Netlify.'
        : res.status === 429 ? 'The puzzle maker is busy. Please try again in a moment.'
        : 'The puzzle maker is having trouble. Please try again.';
      return json(502, { error: msg });
    }
    const data = await res.json();
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const list = (parseArray(text) || []).filter(looksValid).slice(0, count);
    if (!list.length) return json(502, { error: "Those puzzles didn't come out right. Please try again." });
    return json(200, { puzzles: list });
  } catch (e) {
    return json(504, { error: e && e.name === 'AbortError' ? 'That took too long. Please try again.' : 'Could not reach the puzzle maker. Please try again.' });
  } finally {
    clearTimeout(timer);
  }
};
