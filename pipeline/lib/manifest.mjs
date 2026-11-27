// manifest.mjs: the one definition of a Frontier submission manifest, and the one place tiers are derived.
// Authors describe their work. They cannot set a tier, a rubric state, or a claim line. Those come from checks and named people.
// Four kinds: result (a candidate solution), attempt (a logged try, failures included), prior_art (evidence-bearing literature audit),
// reader_note (a person's read of a statement or a registry entry).
import { KINDS, AUTONOMY, VERDICTS, OUTCOMES, FINDINGS, MODEL_CLASSES, LICENSES } from './enums.mjs';

export const SCHEMA = 'frontier-submission/1';
export { LICENSES };
const ALLOWED = new Set(['schema', 'kind', 'problem', 'unit', 'proposed_cell', 'verifier', 'contributor', 'orcid', 'affiliation', 'files', 'claimed_tier', 'repository', 'commit', 'palomar_id', 'preflight_run',
  'prior_art_notes', 'limits', 'failed_attempts', 'ai_assistance', 'autonomy', 'harness', 'budget', 'outcome', 'finding', 'coverage', 'citations', 'verdict', 'concerns', 'license', 'created']);
const LONG = ['prior_art_notes', 'limits', 'failed_attempts', 'ai_assistance', 'concerns'];
const isStr = (x, min = 0, max = 4000) => typeof x === 'string' && x.trim().length >= min && x.length <= max;

// -> string[] of problems. Empty means valid.
//   ctx.problemIds: Set of problem ids. ctx.unitIds: Set of work-unit ids (optional). ctx.dir: { problem: <folder key>, name }.
export function validate(m, { problemIds, unitIds = null, dir = null }) {
  const p = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return ['manifest is not a JSON object'];
  for (const k of Object.keys(m)) if (!ALLOWED.has(k)) p.push(`unknown field "${k}" (tiers, rubric states and claim lines cannot be set by an author)`);
  if (m.schema !== SCHEMA) p.push(`schema must be "${SCHEMA}"`);
  const kind = m.kind === undefined ? 'result' : m.kind;
  if (!KINDS.includes(kind)) { p.push(`kind must be one of ${KINDS.join(', ')}`); return p; }

  // identity of the target: results name a problem, every other kind names a work unit
  const key = kind === 'result' ? m.problem : m.unit;
  if (kind === 'result') { if (typeof m.problem !== 'string' || !problemIds.has(m.problem)) p.push(`problem "${m.problem}" is not in the registry`); }
  else if (typeof m.unit !== 'string' || !/^WU-[A-Z_]+-[A-Za-z0-9-]+$/.test(m.unit)) p.push('unit must be a work-unit id such as WU-PRIOR_ART-FC-ERDOS-10');
  else if (unitIds && !unitIds.has(m.unit)) p.push(`unit "${m.unit}" is not in the work registry`);
  if (dir && key && dir.problem !== key) p.push(`folder says ${dir.problem} but the manifest says ${key}`);

  if (!isStr(m.contributor, 1, 64)) p.push('contributor must be a non-empty handle of at most 64 characters');
  if (m.orcid != null && !/^[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$/.test(m.orcid)) p.push('orcid is malformed');
  if (m.affiliation != null && !isStr(m.affiliation, 1, 120)) p.push('affiliation must be short text (self-declared, not verified)');
  if (kind === 'result' && m.claimed_tier !== 'containment') p.push('claimed_tier must be "containment"');
  if (kind !== 'result' && m.claimed_tier !== undefined) p.push('only a result can carry claimed_tier');
  if (!isStr(m.ai_assistance, 3, 4000)) p.push('ai_assistance is required: say which model and tools were used, or "none"');
  if (!LICENSES.includes(m.license)) p.push(`license must be one of ${LICENSES.join(', ')}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.created || '')) p.push('created must be YYYY-MM-DD');
  for (const k of LONG) if (m[k] != null && !isStr(m[k], 0, 4000)) p.push(`${k} must be text of at most 4000 characters`);
  if (m.files != null && (!Array.isArray(m.files) || m.files.length > 50 || m.files.some((f) => typeof f !== 'string' || f.length > 200))) p.push('files must be a list of at most 50 short strings');
  if (m.autonomy !== undefined && !AUTONOMY.includes(m.autonomy)) p.push(`autonomy must be one of ${AUTONOMY.join(', ')}`);

  if (m.harness !== undefined) {
    if (!m.harness || !/^HX-[A-Z0-9-]+$/.test(m.harness.id || '') || !/^\d+\.\d+\.\d+$/.test(m.harness.version || '')) p.push('harness must be { id: "HX-...", version: "x.y.z" }');
  }
  if (m.budget !== undefined) {
    const b = m.budget;
    if (!b || !Number.isInteger(b.tokens) || b.tokens < 0 || b.tokens > 1e9 || typeof b.minutes !== 'number' || b.minutes < 0 || b.minutes > 100000 || !MODEL_CLASSES.includes(b.model_class)) p.push(`budget must be { tokens: integer, minutes: number, model_class: ${MODEL_CLASSES.join('|')} }`);
  }

  if (kind === 'result') {
    if (m.verifier === 'lean') {
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(m.repository || '')) p.push('repository must look like owner/name');
      if (!/^[0-9a-f]{40}$/.test(m.commit || '')) p.push('commit must be a full 40-character lowercase hex SHA');
      if (m.palomar_id != null && !/^PALOMAR-\d{4}-\d{2}-\d{2}-\d{6}$/.test(m.palomar_id)) p.push('palomar_id is malformed');
      if (m.preflight_run != null && !/^https:\/\/github\.com\/[^\s]+\/actions\/runs\/\d+$/.test(m.preflight_run)) p.push('preflight_run must be a GitHub Actions run URL');
    } else if (m.verifier !== 'certificate') p.push('verifier must be "lean" or "certificate"');
  } else if (m.verifier !== undefined) p.push('only a result names a verifier');

  if (kind === 'attempt') {
    if (!OUTCOMES.includes(m.outcome)) p.push(`outcome must be one of ${OUTCOMES.join(', ')}`);
    if (!isStr(m.failed_attempts, 10)) p.push('an attempt must say what was tried and what happened (failed_attempts, at least 10 characters)');
    if (m.harness === undefined) p.push('an attempt must name its harness');
    if (m.budget === undefined) p.push('an attempt must record its budget');
  }
  if (kind === 'prior_art') {
    if (!FINDINGS.includes(m.finding)) p.push(`finding must be one of ${FINDINGS.join(', ')}`);
    const c = m.coverage;
    if (!c || !Array.isArray(c.sources) || !c.sources.length || !Array.isArray(c.queries) || !c.queries.length || [...c.sources, ...c.queries].some((x) => !isStr(x, 1, 300))) p.push('coverage must list sources and queries searched: { sources: [...], queries: [...] }');
    if (!Array.isArray(m.citations) || m.citations.length > 30) p.push('citations must be a list of at most 30');
    else {
      if ((m.finding === 'found' || m.finding === 'partial') && !m.citations.length) p.push('a found or partial finding needs at least one citation with an exact quote');
      m.citations.forEach((x, i) => {
        if (!x || !/^https:\/\/[^\s]+$/.test(x.url || '')) p.push(`citations[${i}].url must be an https URL`);
        if (!isStr(x && x.quote, 20, 500)) p.push(`citations[${i}].quote must be an exact quote of 20 to 500 characters`);
        if (x && x.claim != null && !isStr(x.claim, 0, 300)) p.push(`citations[${i}].claim is too long`);
      });
    }
  }
  if (kind === 'reader_note') {
    if (!VERDICTS.includes(m.verdict)) p.push(`verdict must be one of ${VERDICTS.join(', ')}`);
    if ((m.verdict === 'concerns' || m.verdict === 'inconsistent') && !isStr(m.concerns, 20)) p.push('concerns must explain the problem in at least 20 characters');
    if (m.citations !== undefined && !Array.isArray(m.citations)) p.push('citations must be a list');
  }
  return p;
}

// The tier rule, in one place. Only a result has a tier. A result is Containment until an independent source says otherwise.
//   machine  : the Palomar registry holds a registered entry at exactly this repository and commit.
//   anything above machine needs a named person (statement review, audit) and is never derived here.
export function derive(m, { palomar = null, commitExists = null, citations = null } = {}) {
  const kind = m.kind === undefined ? 'result' : m.kind;
  const notes = [];
  if (kind !== 'result') {
    if (kind === 'prior_art' && citations) {
      const ok = citations.filter((c) => c.status === 'verified').length;
      notes.push(`${ok} of ${citations.length} citations verified by fetching the page and finding the exact quote. Only verified citations count.`);
    } else if (kind === 'prior_art') notes.push('Citations were not checked (offline).');
    if (kind === 'reader_note') notes.push('Identity is as declared. Attestation is a separate step.');
    return { tier: null, status: 'recorded', rubric: null, notes };
  }
  let tier = 'containment';
  const rubric = { validity: 'pending', fidelity: 'pending', novelty: 'not assessed', depth: '0', reproducibility: 'no script', autonomy: m.autonomy || 'unreported' };
  if (m.verifier === 'lean') {
    if (commitExists === true) rubric.reproducibility = 'script included';
    if (commitExists === false) notes.push('The commit could not be found in the public repository.');
    if (palomar && palomar.found) {
      tier = 'machine'; rubric.validity = 'pass';
      notes.push(`Verified by the Palomar registry (${palomar.match.id}, version ${palomar.match.version}) for the entry's own Challenge. Whether that Challenge equals this problem's formal statement is a fidelity review that has not happened.`);
    } else if (palomar) notes.push(`Not yet verified: ${palomar.reason}.`);
    else notes.push('Registry lookup skipped.');
  } else notes.push('No public checker exists for this family yet, so this stays in Containment until a person reviews it.');
  return { tier, status: 'recorded', rubric, notes };
}
