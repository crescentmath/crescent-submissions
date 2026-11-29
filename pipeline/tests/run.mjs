#!/usr/bin/env node
// Tests for the intake layer. Offline by default; --live also hits the real Palomar registry and the GitHub API.
// Every guard has a case that must fail, so a guard that checks nothing shows up as a red line here.
import { validate, derive } from '../lib/manifest.mjs';
import { resolvePalomar, DATA } from '../lib/palomar.mjs';
import { checkOne } from '../intake-check.mjs';
import { toContribution } from '../ingest.mjs';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const LIVE = process.argv.includes('--live');
let pass = 0, fail = 0;
const t = (name, ok, detail = '') => { (ok ? pass++ : fail++); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`); };

const ids = new Set(['FC-ERDOS-10', 'EQ-2-5']);
const SHA = 'a'.repeat(40);
const good = { schema: 'crescent-submission/1', problem: 'FC-ERDOS-10', verifier: 'lean', contributor: 'tester', claimed_tier: 'containment', repository: 'owner/repo', commit: SHA, ai_assistance: 'none', license: 'CC-BY-4.0', created: '2026-11-24' };
const dir = { problem: 'FC-ERDOS-10', name: 'tester-01' };
const v = (m, d = dir) => validate(m, { problemIds: ids, dir: d });

// ---- manifest validation
t('valid manifest passes', v(good).length === 0, v(good).join('; '));
t('a self-set tier field is rejected', v({ ...good, tier: 'audited' }).some((x) => x.includes('unknown field "tier"')));
t('a self-set claim line is rejected', v({ ...good, claim: 'solved' }).some((x) => x.includes('unknown field')));
t('missing AI disclosure is rejected', v({ ...good, ai_assistance: '' }).some((x) => x.includes('ai_assistance')));
t('claimed_tier above containment is rejected', v({ ...good, claimed_tier: 'machine' }).length > 0);
t('short commit is rejected', v({ ...good, commit: 'abc123' }).some((x) => x.includes('commit')));
t('unknown problem is rejected', v({ ...good, problem: 'NOPE-1' }).some((x) => x.includes('not in the registry')));
t('folder and manifest disagreement is rejected', v(good, { problem: 'EQ-2-5', name: 'x' }).some((x) => x.includes('folder says')));
t('bad ORCID is rejected', v({ ...good, orcid: '123' }).some((x) => x.includes('orcid')));
t('non-lean, non-certificate verifier is rejected', v({ ...good, verifier: 'trust-me' }).some((x) => x.includes('verifier')));

// ---- tier derivation
const found = { found: true, match: { id: 'PALOMAR-2026-01-01-000001', version: 1 } };
t('no registry hit stays Containment', derive(good, { palomar: { found: false, reason: 'none' }, commitExists: true }).tier === 'containment');
t('a registry hit gives Machine-verified', derive(good, { palomar: found, commitExists: true }).tier === 'machine');
t('a registry hit never sets fidelity (a person must)', derive(good, { palomar: found, commitExists: true }).rubric.fidelity === 'pending');
t('a registry hit never sets novelty', derive(good, { palomar: found, commitExists: true }).rubric.novelty === 'not assessed');
t('a missing commit is noted and not rewarded', derive(good, { palomar: { found: false, reason: 'x' }, commitExists: false }).rubric.reproducibility === 'no script');
t('a certificate-family manifest never gets above Containment', derive({ ...good, verifier: 'certificate' }, { palomar: found, commitExists: true }).tier === 'containment');

// ---- resolver logic against a stubbed registry
const REPO = 'owner/repo';
const rec = (over = {}) => ({ id: 'PALOMAR-2026-01-01-000001', version: 1, title: 'T', status: 'registered', registered_at: 'x', trust: { level: 'high' }, review: { outcome: 'neutral' }, formalization: { theorem_names: ['A.b'] }, preservation: { repositories: [{ source_repository: REPO, commit: SHA }] }, ...over });
const stub = (map) => async (url) => { const k = url.replace(DATA, ''); return k in map ? { ok: true, status: 200, json: map[k] } : { ok: false, status: 404, json: null }; };
const reg = { '/repositories/owner/repo.json': { registrations: [{ id: 'PALOMAR-2026-01-01-000001' }] }, '/versions/PALOMAR-2026-01-01-000001.json': { entries: [{ id: 'PALOMAR-2026-01-01-000001', version: 1, status: 'registered', path: 'entries/PALOMAR-2026-01-01-000001-v1.json' }] }, '/entries/PALOMAR-2026-01-01-000001-v1.json': rec() };
t('resolver finds a registered entry at the commit', (await resolvePalomar({ repository: REPO, commit: SHA }, stub(reg))).found === true);
t('resolver is case-insensitive on the repository', (await resolvePalomar({ repository: 'Owner/Repo', commit: SHA }, stub(reg))).found === true);
t('resolver rejects a different commit', (await resolvePalomar({ repository: REPO, commit: 'b'.repeat(40) }, stub(reg))).found === false);
t('resolver rejects a repository with no registration', (await resolvePalomar({ repository: 'nobody/none', commit: SHA }, stub(reg))).found === false);
const withdrawn = { ...reg, '/versions/PALOMAR-2026-01-01-000001.json': { entries: [{ id: 'PALOMAR-2026-01-01-000001', version: 1, status: 'withdrawn', path: 'entries/PALOMAR-2026-01-01-000001-v1.json' }] } };
t('resolver ignores a withdrawn entry', (await resolvePalomar({ repository: REPO, commit: SHA }, stub(withdrawn))).found === false);
const spoof = { ...reg };
t('a palomar_id hint cannot vouch for a different repository', (await resolvePalomar({ repository: 'other/repo', commit: SHA, palomarId: 'PALOMAR-2026-01-01-000001' }, stub(spoof))).found === false);
t('registry outage is reported as transient, not as "not found"', (await resolvePalomar({ repository: REPO, commit: SHA }, async () => ({ ok: false, status: 503, json: null }))).transient === true);
t('malformed input never reaches the network', (await resolvePalomar({ repository: 'x', commit: 'y' }, async () => { throw new Error('network touched'); })).found === false);

// ---- intake end to end (offline, injected lookups)
const tmp = mkdtempSync(join(tmpdir(), 'crescent-intake-'));
mkdirSync(join(tmp, 'FC-ERDOS-10', 'tester-01'), { recursive: true });
writeFileSync(join(tmp, 'FC-ERDOS-10', 'tester-01', 'manifest.json'), JSON.stringify(good));
const one = await checkOne({ dir, manifestPath: join(tmp, 'FC-ERDOS-10', 'tester-01', 'manifest.json'), problemIds: ids, offline: false, deps: { commitExists: async () => true, resolvePalomar: async () => found } });
t('intake accepts and derives Machine-verified from an injected registry hit', one.status === 'accepted' && one.derived.tier === 'machine');
const off = await checkOne({ dir, manifestPath: join(tmp, 'FC-ERDOS-10', 'tester-01', 'manifest.json'), problemIds: ids, offline: true });
t('offline intake never claims verification', off.derived.tier === 'containment');
writeFileSync(join(tmp, 'FC-ERDOS-10', 'tester-01', 'manifest.json'), '{not json');
t('invalid JSON is reported, not thrown', (await checkOne({ dir, manifestPath: join(tmp, 'FC-ERDOS-10', 'tester-01', 'manifest.json'), problemIds: ids })).status === 'invalid');

// ---- ingest rules
const acc = { status: 'accepted', id: 'FC-ERDOS-10/tester-01', dir, derived: derive(good, { palomar: { found: false, reason: 'x' }, commitExists: true }), palomar: null };
const accM = { ...acc, derived: derive(good, { palomar: found, commitExists: true }), palomar: found };
t('ingest builds an entry with the author handle and the disclosure', (() => { const e = toContribution(accM, good); return e.by === 'tester' && e.assist === 'none' && e.tier === 'machine'; })());
t('review cannot promote an unchecked result', (() => { try { toContribution(acc, good, { tier: 'reviewed', reviewer: 'r', date: '2026-11-24' }); return false; } catch (e) { return /cannot be promoted/.test(e.message); } })());
t('review needs a named reviewer and a date', (() => { try { toContribution(accM, good, { tier: 'reviewed' }); return false; } catch (e) { return /named reviewer/.test(e.message); } })());
t('review can raise a checked result', toContribution(accM, good, { tier: 'reviewed', reviewer: 'r', date: '2026-11-24', rubric: { fidelity: 'reviewed' } }).rubric.fidelity === 'reviewed');
t('review can kill with a reason', toContribution(acc, good, { tier: 'killed', reviewer: 'r', date: '2026-11-24', reason: 'bad' }).killedReason === 'bad');


// ---- workflow lint: the safety properties of the two workflows are asserted, not assumed
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
const firstExisting = (rels) => { for (const r of rels) { const u = new URL(r, import.meta.url); if (existsSync(u)) return u; } throw new Error('workflow not found: ' + rels.join(' | ')); };
// source tree layout first, then the published bundle layout
const intakeUrl = firstExisting(['../templates/submissions-repo/.github/workflows/intake.yml', '../../.github/workflows/intake.yml']);
const palomarUrl = firstExisting(['../templates/contributor-repo/.github/workflows/palomar-preflight.yml', '../../templates/contributor-repo/.github/workflows/palomar-preflight.yml']);
const wfIntake = readFileSync(intakeUrl, 'utf8');
const wfPalomar = readFileSync(palomarUrl, 'utf8');
const code = (w) => w.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
t('intake never uses pull_request_target', !/pull_request_target/.test(code(wfIntake)));
t('intake has read-only permissions', /permissions:\s*\n\s+contents: read/.test(code(wfIntake)));
t('intake uses no secrets', !/secrets\./.test(code(wfIntake)));
t('intake takes its checking code from the base commit', /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\s*\n\s+path: trusted/.test(wfIntake) && /intake-check\.mjs/.test(wfIntake) && /node trusted\//.test(wfIntake));
t('intake never runs code from the pr checkout', !/node pr\//.test(code(wfIntake)) && !/(npm|pip|lake|lean)/.test(code(wfIntake)));
t('intake has a timeout', /timeout-minutes: \d+/.test(wfIntake));
t('intake refuses pull requests that touch files outside submissions/', /grep -v '\^submissions\/'/.test(wfIntake));
t('every action is pinned to a full commit SHA', [...code(wfIntake).matchAll(/uses: ([^\s]+)/g)].every((m) => /@[0-9a-f]{40}$/.test(m[1])));
const pin = [...code(wfPalomar).matchAll(/@([0-9a-f]{40})|pipeline_commit: ([0-9a-f]{40})/g)].map((m) => m[1] || m[2]);
t('palomar preflight pins the workflow and pipeline_commit to the same full commit', pin.length === 2 && pin[0] === pin[1], pin.join(' '));
t('palomar preflight request_id is 12 lowercase alphanumerics', /request_id: [a-z0-9]{12}\s*$/m.test(wfPalomar));
const fp = (u) => decodeURIComponent(u.pathname).replace(/^\/([A-Za-z]:)/, '$1');
const py = spawnSync('python', ['-c', 'import sys,yaml; [yaml.safe_load(open(f,encoding="utf8")) for f in sys.argv[1:]]; print("ok")', fp(intakeUrl), fp(palomarUrl)], { encoding: 'utf8' });
t('both workflows are valid YAML', py.status === 0 && /ok/.test(py.stdout), (py.stderr || '').slice(0, 200));
// a lint that cannot fail is decoration: prove it can
t('lint control: a pull_request_target workflow would be caught', /pull_request_target/.test(code('on:\n  pull_request_target:\n')));
t('lint control: an unpinned action would be caught', !/@[0-9a-f]{40}$/.test('actions/checkout@v4'));

// ---- record kinds: attempt, prior_art, reader_note
import { verifyCitation, urlProblem, htmlToText, norm } from '../lib/citation.mjs';
import { toRecord } from '../ingest.mjs';
const units = new Set(['WU-PRIOR_ART-FC-ERDOS-10', 'WU-ATTEMPT-FC-ERDOS-10', 'WU-STATEMENT_READ-FC-ERDOS-10']);
const base = { schema: 'crescent-submission/1', contributor: 'tester', ai_assistance: 'none', license: 'CC-BY-4.0', created: '2026-11-24' };
const QUOTE = 'Mono-monostaticity is therefore intrinsically multi-harmonic.';
const attempt = { ...base, kind: 'attempt', unit: 'WU-ATTEMPT-FC-ERDOS-10', outcome: 'dead_end', failed_attempts: 'Tried a sieve argument; the error term was too large.', harness: { id: 'HX-LEAN-PACK', version: '0.1.0' }, budget: { tokens: 120000, minutes: 40, model_class: 'frontier_hosted' } };
const prior = { ...base, kind: 'prior_art', unit: 'WU-PRIOR_ART-FC-ERDOS-10', finding: 'found', coverage: { sources: ['arXiv'], queries: ['primes and powers of two'] }, citations: [{ url: 'https://example.org/a', quote: QUOTE, claim: 'x' }] };
const note = { ...base, kind: 'reader_note', unit: 'WU-STATEMENT_READ-FC-ERDOS-10', verdict: 'consistent', affiliation: 'declared only' };
const vk = (m, d) => validate(m, { problemIds: ids, unitIds: units, dir: d || { problem: m.unit, name: 'tester-01' } });
t('a valid attempt passes', vk(attempt).length === 0, vk(attempt).join('; '));
t('an attempt without a harness is rejected', vk({ ...attempt, harness: undefined }).some((x) => x.includes('harness')));
t('an attempt without a budget is rejected', vk({ ...attempt, budget: undefined }).some((x) => x.includes('budget')));
t('an attempt with an unknown outcome is rejected', vk({ ...attempt, outcome: 'solved' }).some((x) => x.includes('outcome')));
t('an attempt must say what happened', vk({ ...attempt, failed_attempts: 'no' }).some((x) => x.includes('failed_attempts')));
t('a valid prior-art audit passes', vk(prior).length === 0, vk(prior).join('; '));
t('a found prior-art audit needs a citation', vk({ ...prior, citations: [] }).some((x) => x.includes('citation')));
t('a short quote is rejected', vk({ ...prior, citations: [{ url: 'https://example.org/a', quote: 'too short' }] }).some((x) => x.includes('quote')));
t('a non-https citation is rejected', vk({ ...prior, citations: [{ url: 'http://example.org/a', quote: QUOTE }] }).some((x) => x.includes('https')));
t('prior art must state its coverage', vk({ ...prior, coverage: undefined }).some((x) => x.includes('coverage')));
t('a valid reader note passes', vk(note).length === 0, vk(note).join('; '));
t('a concerns verdict must explain itself', vk({ ...note, verdict: 'concerns' }).some((x) => x.includes('concerns')));
t('only a result may claim a tier', vk({ ...note, claimed_tier: 'containment' }).some((x) => x.includes('claimed_tier')));
t('only a result may name a verifier', vk({ ...note, verifier: 'lean' }).some((x) => x.includes('verifier')));
t('an unknown work unit is rejected', vk({ ...note, unit: 'WU-STATEMENT_READ-NOPE-1' }).some((x) => x.includes('not in the work registry')));
t('a folder that does not match the unit is rejected', vk(note, { problem: 'WU-STATEMENT_READ-OTHER', name: 'x' }).some((x) => x.includes('folder says')));
t('an unknown autonomy value is rejected', v({ ...good, autonomy: 'magic' }).some((x) => x.includes('autonomy')));
t('autonomy flows into the rubric and defaults to unreported', derive({ ...good, autonomy: 'ai_led' }, { palomar: found, commitExists: true }).rubric.autonomy === 'ai_led' && derive(good, { palomar: found, commitExists: true }).rubric.autonomy === 'unreported');
t('an attempt and a prior-art audit never get a tier', derive(attempt, {}).tier === null && derive(prior, {}).tier === null);
t('prior-art notes count only verified citations', /1 of 2 citations verified/.test(derive(prior, { citations: [{ status: 'verified' }, { status: 'not_found' }] }).notes[0]));
t('a bad budget shape is rejected', vk({ ...attempt, budget: { tokens: -1, minutes: 5, model_class: 'x' } }).some((x) => x.includes('budget')));

// ---- citation verifier (stubbed pages)
const page = (body, type = 'text/html; charset=utf-8') => async (url) => ({ ok: true, status: 200, type, finalUrl: url, text: body });
const U = 'https://arxiv.org/abs/2608.11213';
t('citation: an exact quote verifies', (await verifyCitation({ url: U, quote: QUOTE }, page(`<p>${QUOTE}</p>`))).status === 'verified');
t('citation: a fabricated quote is not found', (await verifyCitation({ url: U, quote: 'Mono-monostaticity is therefore impossible.' }, page(`<p>${QUOTE}</p>`))).status === 'not_found');
t('citation: whitespace, entities and smart quotes are normalized', (await verifyCitation({ url: U, quote: "It's a   test of the quote matcher, with  spacing." }, page('<p>It&#39;s a test of\n the quote matcher,&nbsp;with spacing.</p>'))).status === 'verified');
t('citation: a quote that exists only inside a script tag does not verify', (await verifyCitation({ url: U, quote: QUOTE }, page(`<script>var s = "${QUOTE}";</script><p>nothing</p>`))).status === 'not_found');
t('citation: a PDF is reported as unsupported, never verified', (await verifyCitation({ url: U, quote: QUOTE }, page('%PDF-1.7', 'application/pdf'))).status === 'unsupported');
t('citation: http is refused', (await verifyCitation({ url: 'http://arxiv.org/abs/1', quote: QUOTE }, page(QUOTE))).status === 'rejected');
t('citation: localhost is refused without a fetch', (await verifyCitation({ url: 'https://localhost/x', quote: QUOTE }, async () => { throw new Error('network touched'); })).status === 'rejected');
t('citation: IP addresses are refused', urlProblem('https://127.0.0.1/x') !== null && urlProblem('https://[::1]/x') !== null && urlProblem('https://10.0.0.5/x') !== null);
t('citation: credentials in a URL are refused', urlProblem('https://user:pw@example.org/x') !== null);
t('citation: a short quote is refused', (await verifyCitation({ url: U, quote: 'short' }, page('short'))).status === 'rejected');
t('citation: a network error is unreachable, not verified', (await verifyCitation({ url: U, quote: QUOTE }, async () => { throw new Error('boom'); })).status === 'unreachable');
t('citation: HTTP 404 is unreachable', (await verifyCitation({ url: U, quote: QUOTE }, async (u) => ({ ok: false, status: 404, type: 'text/html', finalUrl: u, text: '' }))).status === 'unreachable');
t('citation: a redirect to a refused host is refused', (await verifyCitation({ url: U, quote: QUOTE }, async () => ({ ok: true, status: 200, type: 'text/html', finalUrl: 'https://localhost/x', text: QUOTE }))).status === 'rejected');
t('citation: htmlToText drops markup but keeps text', htmlToText('<b>a</b> &amp; <i>b</i>').replace(/\s+/g, ' ').trim() === 'a & b');
t('citation: norm is case-insensitive', norm('ABC  def') === norm('abc DEF'));

// ---- intake and ingest for the new kinds
const tmp2 = mkdtempSync(join(tmpdir(), 'crescent-kinds-'));
mkdirSync(join(tmp2, 'WU-PRIOR_ART-FC-ERDOS-10', 'tester-01'), { recursive: true });
writeFileSync(join(tmp2, 'WU-PRIOR_ART-FC-ERDOS-10', 'tester-01', 'manifest.json'), JSON.stringify(prior));
const pDir = { problem: 'WU-PRIOR_ART-FC-ERDOS-10', name: 'tester-01' };
const pOne = await checkOne({ dir: pDir, manifestPath: join(tmp2, 'WU-PRIOR_ART-FC-ERDOS-10', 'tester-01', 'manifest.json'), problemIds: ids, unitIds: units, offline: false, deps: { verifyAll: async () => [{ url: 'https://example.org/a', status: 'verified' }] } });
t('intake runs the citation verifier for prior art and records the result', pOne.status === 'accepted' && pOne.citations[0].status === 'verified' && pOne.derived.tier === null);
t('intake rejects an unknown unit', (await checkOne({ dir: pDir, manifestPath: join(tmp2, 'WU-PRIOR_ART-FC-ERDOS-10', 'tester-01', 'manifest.json'), problemIds: ids, unitIds: new Set(['WU-OTHER-X']), offline: true })).status === 'invalid');
const priorRec = toRecord(pOne, prior);
t('ingest turns prior art into a record with per-citation status', priorRec.kind === 'prior_art' && priorRec.citations[0].status === 'verified' && priorRec.citations_verified.verified === 1 && !('tier' in priorRec));
t('ingest keeps declared identity on a reader note', toRecord({ status: 'accepted', kind: 'reader_note', dir: { problem: 'WU-STATEMENT_READ-FC-ERDOS-10', name: 'tester-01' }, derived: { notes: [] } }, note).identity === 'declared');
t('ingest refuses to turn a result into a record', (() => { try { toRecord({ status: 'accepted', kind: 'result', dir, derived: { notes: [] } }, good); return false; } catch (e) { return /toContribution/.test(e.message); } })());
t('ingest refuses to tier a non-result', (() => { try { toContribution({ status: 'accepted', dir, derived: { tier: null, notes: [] } }, attempt); return false; } catch (e) { return /no tier/.test(e.message); } })());

// ---- live checks against the real services
if (LIVE) {
  const REAL = { repository: 'icekylinx/jsp-000523-proof', commit: '59d41a6a1f3b8f99f148fa21b21e834525eed3a5' };
  const a = await resolvePalomar(REAL);
  t('LIVE a real registered entry resolves at its recorded commit', a.found && a.match.id === 'PALOMAR-2026-11-23-000012', JSON.stringify(a).slice(0, 200));
  t('LIVE the real entry reports status registered and a trust level', a.found && a.match.status === 'registered' && !!a.match.trust);
  const b = await resolvePalomar({ ...REAL, commit: 'c'.repeat(40) });
  t('LIVE the same repository at a different commit does not resolve', b.found === false && /exact commit/.test(b.reason), JSON.stringify(b).slice(0, 200));
  const c = await resolvePalomar({ repository: 'nobody-crescent-test/none', commit: REAL.commit });
  t('LIVE an unregistered repository does not resolve', c.found === false);
  const d = await resolvePalomar({ repository: 'someone-else/other', commit: REAL.commit, palomarId: 'PALOMAR-2026-11-23-000012' });
  t('LIVE a real id used as a hint cannot vouch for a different repository', d.found === false);
  const live1 = await verifyCitation({ url: 'https://arxiv.org/abs/2608.11213', quote: 'Mono-monostaticity is therefore intrinsically multi-harmonic.' });
  t('LIVE citation: a real abstract sentence verifies against the live arXiv page', live1.status === 'verified', JSON.stringify(live1));
  const live2 = await verifyCitation({ url: 'https://arxiv.org/abs/2608.11213', quote: 'Mono-monostaticity is therefore trivially achieved by every harmonic.' });
  t('LIVE citation: a fabricated sentence is not found on the live arXiv page', live2.status === 'not_found', JSON.stringify(live2));
}
console.log(`\n${pass} passed, ${fail} failed${LIVE ? ' (live included)' : ' (offline)'}`);
process.exit(fail ? 1 : 0);
