#!/usr/bin/env node
// intake-check.mjs: the check that runs on a pull request to the Crescent submissions repo.
// It reads manifests as DATA. It never executes, builds or imports anything a contributor wrote.
//   node pipeline/intake-check.mjs --problems <problems.json> [--units <work-units.json>] [--submissions submissions] [--out results] [--offline]
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { validate, derive } from './lib/manifest.mjs';
import { resolvePalomar } from './lib/palomar.mjs';
import { verifyAll } from './lib/citation.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };
const OFFLINE = process.argv.includes('--offline');

async function commitExists(repository, commit) {
  const headers = { 'user-agent': 'crescent-intake/0.1', accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${repository}/commits/${commit}`, { headers });
  if (res.status === 200) return true;
  if (res.status === 404 || res.status === 422) return false;
  return null; // rate limited or unavailable: unknown, never guessed
}

export async function checkOne({ dir, manifestPath, problemIds, unitIds = null, offline = OFFLINE, deps = {} }) {
  const raw = readFileSync(manifestPath, 'utf8');
  const result = { id: `${dir.problem}/${dir.name}`, dir, kind: null, status: 'invalid', problems: [], derived: null, palomar: null, commitExists: null, citations: null, manifest_sha256: createHash('sha256').update(raw).digest('hex'), checked_at: new Date().toISOString() };
  let m;
  try { m = JSON.parse(raw); } catch (e) { result.problems = ['manifest.json is not valid JSON']; return result; }
  result.kind = m && m.kind === undefined ? 'result' : (m && m.kind) || null;
  result.problems = validate(m, { problemIds, unitIds, dir });
  if (result.problems.length) return result;
  result.status = 'accepted';
  if (result.kind === 'result' && m.verifier === 'lean' && !offline) {
    result.commitExists = await (deps.commitExists || commitExists)(m.repository, m.commit);
    result.palomar = await (deps.resolvePalomar || resolvePalomar)({ repository: m.repository, commit: m.commit, palomarId: m.palomar_id });
  }
  if (result.kind === 'prior_art' && !offline) result.citations = await (deps.verifyAll || verifyAll)(m.citations);
  result.derived = derive(m, { palomar: result.palomar, commitExists: result.commitExists, citations: result.citations });
  return result;
}

export function listManifests(root) {
  const out = [];
  if (!existsSync(root)) return out;
  for (const key of readdirSync(root)) {
    const pdir = join(root, key);
    if (!statSync(pdir).isDirectory() || key.startsWith('_')) continue;
    for (const name of readdirSync(pdir)) {
      const mp = join(pdir, name, 'manifest.json');
      if (existsSync(mp)) out.push({ dir: { problem: key, name }, manifestPath: mp });
    }
  }
  return out;
}

async function main() {
  const problemsPath = arg('problems'); if (!problemsPath) { console.error('--problems <problems.json> is required'); process.exit(2); }
  const unitsPath = arg('units');
  const root = arg('submissions', 'submissions'), outDir = arg('out', 'results');
  const problemIds = new Set(JSON.parse(readFileSync(problemsPath, 'utf8')).map((p) => p.id));
  const unitIds = unitsPath && existsSync(unitsPath) ? new Set(JSON.parse(readFileSync(unitsPath, 'utf8')).map((u) => u.id)) : null;
  mkdirSync(outDir, { recursive: true });
  const rows = [];
  for (const f of listManifests(root)) {
    const r = await checkOne({ ...f, problemIds, unitIds });
    writeFileSync(join(outDir, `${f.dir.problem}__${f.dir.name}.json`), JSON.stringify(r, null, 2) + '\n');
    rows.push(r);
  }
  const md = ['## Crescent intake', '', `${rows.length} submission(s) checked${OFFLINE ? ' (offline: registry, GitHub and citation lookups skipped)' : ''}. No contributor code was executed.`, '',
    '| Submission | Kind | Result | Tier | Notes |', '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${r.kind || '-'} | ${r.status} | ${r.derived && r.derived.tier ? r.derived.tier : '-'} | ${(r.problems.length ? r.problems : r.derived ? r.derived.notes : []).join('; ').replace(/\|/g, '/')} |`), '',
    ...rows.filter((r) => r.status === 'invalid').flatMap((r) => [`### Fix needed: ${r.id}`, '', ...(r.problems.length ? r.problems : ['The manifest could not be read.']).map((p) => `- ${p}`), '']),
    !rows.length ? 'No manifests were found under submissions/.' : rows.some((r) => r.status === 'invalid') ? 'Edit the files in this pull request and push again; the check re-runs. Nothing is merged until it passes and a person reviews it.' : 'Accepted means the manifest is well formed and its claims were checked as far as the table says. It does not mean the work is correct. A person reviews before anything is shown on the site.', ''].join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  process.exit(rows.some((r) => r.status === 'invalid') ? 1 : 0);
}
if (process.argv[1] && process.argv[1].endsWith('intake-check.mjs')) main();
