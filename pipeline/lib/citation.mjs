// citation.mjs: verify that a quoted passage really appears at a URL. Deterministic, no model involved.
// A citation counts only when the page is fetched and the exact quote (after whitespace, quote-mark and dash normalization) is found.
// Outcomes: verified | not_found | unreachable | unsupported | rejected.  "Cannot check" is never reported as "verified".
const MAX_BYTES = 2_000_000;

export const norm = (s) => String(s)
  .replace(/[‘’‛]/g, "'").replace(/[“”‟]/g, '"').replace(/[‐-―−]/g, '-')
  .replace(/ /g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

export function htmlToText(html) {
  return html.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

// refuse anything that is not a plain public https URL (this runs on CI runners, so no local or private addresses)
export function urlProblem(u) {
  let x; try { x = new URL(u); } catch (e) { return 'not a valid URL'; }
  if (x.protocol !== 'https:') return 'only https URLs are fetched';
  const h = x.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return 'local hostnames are refused';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) return 'IP-address hosts are refused';
  if (x.username || x.password) return 'URLs with credentials are refused';
  return null;
}

export async function defaultFetchText(url) {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'frontier-citation-check/0.1', accept: 'text/html,text/plain;q=0.9,*/*;q=0.1' } });
  const type = res.headers.get('content-type') || '';
  const buf = new Uint8Array(await res.arrayBuffer());
  return { ok: res.ok, status: res.status, type, finalUrl: res.url, text: buf.length <= MAX_BYTES ? new TextDecoder('utf-8', { fatal: false }).decode(buf) : null };
}

// -> { status, reason? }
export async function verifyCitation({ url, quote }, fetchText = defaultFetchText) {
  const bad = urlProblem(url); if (bad) return { status: 'rejected', reason: bad };
  if (typeof quote !== 'string' || quote.trim().length < 20 || quote.length > 500) return { status: 'rejected', reason: 'a quote must be 20 to 500 characters' };
  let r;
  try { r = await fetchText(url); } catch (e) { return { status: 'unreachable', reason: String(e.message || e).slice(0, 120) }; }
  if (r.finalUrl && urlProblem(r.finalUrl)) return { status: 'rejected', reason: 'the URL redirected somewhere that is refused' };
  if (!r.ok) return { status: 'unreachable', reason: `HTTP ${r.status}` };
  if (r.text === null) return { status: 'unsupported', reason: 'the page is too large to check' };
  if (!/text\/|html|xml|json/i.test(r.type || 'text/html')) return { status: 'unsupported', reason: `content type ${r.type} cannot be searched for text` };
  const body = /html|xml/i.test(r.type || 'text/html') ? htmlToText(r.text) : r.text;
  return norm(body).includes(norm(quote)) ? { status: 'verified' } : { status: 'not_found', reason: 'the exact quote does not appear on the page' };
}

export async function verifyAll(citations, fetchText) {
  const out = [];
  for (const c of citations || []) out.push({ url: c.url, ...(await verifyCitation(c, fetchText)) });
  return out;
}
