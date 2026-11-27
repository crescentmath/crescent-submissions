#!/usr/bin/env node
// ingest.mjs: turn intake results (plus human review files) into site data.
//   results of kind "result"  -> data/contributions.json   (tiered)
//   every other kind          -> data/records.json         (attempts, prior-art audits, reader notes; never tiered)
// Dry run by default. A person runs it when cutting a release. Nothing runs it on a schedule.
//   node pipeline/ingest.mjs --results results --submissions submissions [--reviews reviews] [--data data/contributions.json] [--records data/records.json] [--write]
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const HUMAN_TIERS = new Set(['reviewed', 'audited', 'released', 'killed']);
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : d; };

// -> contribution entry (the shape build.mjs reads). `review` is optional and comes from a person, never from the author.
export function toContribution(result, manifest, review = null) {
  if (result.status !== 'accepted') throw new Error(`${result.id} is not accepted`);
  const d = result.derived;
  if (!d.tier) throw new Error(`${result.id} is not a result and has no tier`);
  let tier = d.tier, rubric = { ...d.rubric }, killedReason;
  const notes = [...d.notes];
  if (review) {
    if (!review.reviewer || !/^\d{4}-\d{2}-\d{2}$/.test(review.date || '')) throw new Error(`${result.id}: a review needs a named reviewer and a date`);
    if (!HUMAN_TIERS.has(review.tier)) throw new Error(`${result.id}: review tier must be one of ${[...HUMAN_TIERS].join(', ')}`);
    if (review.tier !== 'killed' && d.tier === 'containment') throw new Error(`${result.id}: a result the checker has not accepted cannot be promoted by review`);
    tier = review.tier; Object.assign(rubric, review.rubric || {});
    if (review.tier === 'killed') killedReason = review.reason || 'No reason recorded.';
    notes.push(`Reviewed by ${review.reviewer} on ${review.date}.`);
  }
  const m = manifest;
  const entry = {
    id: `C-${result.dir.problem}-${result.dir.name}`, problem: m.problem, by: m.contributor, date: m.created, tier,
    assist: m.ai_assistance, files: [...(m.files || []), ...(m.verifier === 'lean' ? [`${m.repository}@${m.commit.slice(0, 10)}`] : [])],
    rubric, note: notes.join(' ')
  };
  if (m.harness) entry.harness = m.harness;
  if (m.budget) entry.budget = m.budget;
  if (m.verifier === 'lean') entry.source = { repository: m.repository, commit: m.commit, url: `https://github.com/${m.repository}/tree/${m.commit}` };
  if (result.palomar && result.palomar.found) entry.palomar = result.palomar.match;
  if (killedReason) entry.killedReason = killedReason;
  return entry;
}

// -> record entry for attempts, prior-art audits and reader notes. Nothing here has a tier.
export function toRecord(result, manifest) {
  if (result.status !== 'accepted') throw new Error(`${result.id} is not accepted`);
  const m = manifest, kind = result.kind;
  if (kind === 'result') throw new Error(`${result.id} is a result: use toContribution`);
  const r = { id: `R-${result.dir.problem}-${result.dir.name}`, kind, unit: m.unit, by: m.contributor, date: m.created, assist: m.ai_assistance, autonomy: m.autonomy || 'unreported', note: result.derived.notes.join(' ') };
  if (m.harness) r.harness = m.harness;
  if (m.budget) r.budget = m.budget;
  if (m.orcid) r.orcid = m.orcid;
  if (m.affiliation) r.affiliation = m.affiliation;
  if (kind === 'attempt') { r.outcome = m.outcome; r.summary = m.failed_attempts; }
  if (kind === 'prior_art') {
    r.finding = m.finding; r.coverage = m.coverage;
    const checks = result.citations || [];
    r.citations = (m.citations || []).map((c, i) => ({ url: c.url, quote: c.quote, claim: c.claim || null, status: checks[i] ? checks[i].status : 'unchecked' }));
    r.citations_verified = { checked: checks.length, verified: checks.filter((c) => c.status === 'verified').length };
  }
  if (kind === 'reader_note') { r.verdict = m.verdict; r.concerns = m.concerns || ''; r.identity = 'declared'; }
  return r;
}

function main() {
  const resultsDir = arg('results', 'results'), subDir = arg('submissions', 'submissions'), revDir = arg('reviews', 'reviews');
  const dataPath = arg('data', 'data/contributions.json'), recPath = arg('records', 'data/records.json');
  const contribs = [], records = [];
  for (const f of existsSync(resultsDir) ? readdirSync(resultsDir).filter((x) => x.endsWith('.json')) : []) {
    const r = JSON.parse(readFileSync(join(resultsDir, f), 'utf8'));
    if (r.status !== 'accepted') { console.log(`skip ${r.id}: ${r.problems.join('; ')}`); continue; }
    const m = JSON.parse(readFileSync(join(subDir, r.dir.problem, r.dir.name, 'manifest.json'), 'utf8'));
    if (r.kind === 'result') {
      const rp = join(revDir, `${r.dir.problem}__${r.dir.name}.json`);
      contribs.push(toContribution(r, m, existsSync(rp) ? JSON.parse(readFileSync(rp, 'utf8')) : null));
    } else records.push(toRecord(r, m));
  }
  const merge = (path, entries) => { const cur = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : []; const by = new Map(cur.map((c) => [c.id, c])); entries.forEach((e) => by.set(e.id, e)); return [...by.values()]; };
  const nextC = merge(dataPath, contribs), nextR = merge(recPath, records);
  console.log(`${contribs.length} result(s) and ${records.length} record(s) from intake; ${nextC.length} contribution(s) and ${nextR.length} record(s) after merge.`);
  contribs.forEach((e) => console.log(`  ${e.id}  tier=${e.tier}  palomar=${e.palomar ? e.palomar.id : 'none'}`));
  records.forEach((e) => console.log(`  ${e.id}  kind=${e.kind}`));
  if (process.argv.includes('--write')) { writeFileSync(dataPath, JSON.stringify(nextC, null, 2) + '\n'); writeFileSync(recPath, JSON.stringify(nextR, null, 2) + '\n'); console.log(`wrote ${dataPath} and ${recPath}`); } else console.log('dry run: nothing written (pass --write)');
}
if (process.argv[1] && process.argv[1].endsWith('ingest.mjs')) main();
