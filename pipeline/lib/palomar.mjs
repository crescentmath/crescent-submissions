// palomar.mjs: ask the public Palomar registry whether a repository at a commit is a registered, machine-checked result.
// Crescent never runs Lean. It reads the registry's public JSON (CC0, per https://palomar-registry.org/llms.txt) and trusts
// nothing the contributor wrote about it: the claim is re-derived from the registry's own record.
//
// Endpoints used (all GET, no auth), shapes read on 2026-11-24:
//   /repositories/{owner}/{repo}.json   -> { registrations: [{ id, comparator_config_path, project_path }], ... }   (lowercase path)
//   /versions/{id}.json                 -> { entries: [{ id, path, status, title, version }] }
//   /entries/{id}-v{N}.json             -> full record: status, title, trust.level, review.outcome, registered_at,
//                                          formalization.theorem_names, preservation.repositories[{ commit, source_repository }]

export const DATA = 'https://data.palomar-registry.org';

export async function defaultFetch(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'crescent-intake/0.1', accept: 'application/json' } });
  if (res.status === 404) return { ok: false, status: 404, json: null };
  if (!res.ok) return { ok: false, status: res.status, json: null };
  return { ok: true, status: res.status, json: await res.json() };
}

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SHA_RE = /^[0-9a-f]{40}$/;

// -> { found: boolean, reason?: string, match?: {...}, candidates: string[] }
export async function resolvePalomar({ repository, commit, palomarId = null }, fetchJson = defaultFetch) {
  if (!REPO_RE.test(repository || '') || !SHA_RE.test(commit || '')) return { found: false, reason: 'repository or commit is malformed', candidates: [] };
  const repo = repository.toLowerCase();
  const reg = await fetchJson(`${DATA}/repositories/${repo}.json`);
  if (!reg.ok && reg.status !== 404) return { found: false, reason: `registry lookup failed (HTTP ${reg.status}); try again`, candidates: [], transient: true };
  const ids = new Set(reg.ok ? (reg.json?.registrations || []).map((r) => r.id) : []);
  if (palomarId) ids.add(palomarId); // a hint only: the record must still name this repository and commit
  if (!ids.size) return { found: false, reason: 'the registry has no registration for this repository', candidates: [] };

  for (const id of ids) {
    const ver = await fetchJson(`${DATA}/versions/${id}.json`);
    if (!ver.ok) continue;
    const entries = [...(ver.json?.entries || [])].sort((a, b) => b.version - a.version);
    for (const e of entries) {
      if (e.status !== 'registered') continue;
      const rec = await fetchJson(`${DATA}/${e.path}`);
      if (!rec.ok) continue;
      const hit = (rec.json.preservation?.repositories || []).some((r) => String(r.source_repository).toLowerCase() === repo && r.commit === commit);
      if (hit) {
        const r = rec.json;
        return {
          found: true, candidates: [...ids],
          match: {
            id: r.id, version: r.version, title: r.title, status: r.status, registered_at: r.registered_at || null,
            trust: r.trust?.level || null, review: r.review?.outcome || null, theorems: r.formalization?.theorem_names || [],
            url: `https://palomar-registry.org/entry?id=${r.id}&version=${r.version}`
          }
        };
      }
    }
  }
  return { found: false, reason: 'the registry has entries for this repository, but none registered at this exact commit', candidates: [...ids] };
}
