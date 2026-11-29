# Crescent pipeline

The pipeline decides what Crescent is allowed to say about a contribution. It is built around one choice:
**Crescent does not run Lean.** The Palomar registry (https://palomar-registry.org) already does the hard part: Comparator
compares a Solution against a small auditable Challenge, the Lean kernel and an independent kernel check the exported proof,
and an editorial review reads the whole submission. The formal-conjectures project asks research proofs to link to a Palomar
entry. Duplicating that would be worse and would put untrusted code on our runners.

## Flow

```
contributor repo ──(preflight: Palomar's reusable workflow, in their repo)──> Palomar registry (their sign-in, their choice)
        │                                                                          │
        └── manifest PR ──> Crescent intake (reads manifest as DATA) ── asks ──────┘
                                   │         the registry's public JSON, trusts nothing the author wrote
                                   ▼
                     results/*.json ──(a person runs ingest.mjs at release time)──> data/contributions.json ──> site
```

## What each piece does

| Piece | Job | Executes contributor code? |
|---|---|---|
| `templates/contributor-repo/` | Starting point for the contributor's own repo, with Palomar's preflight pinned. | No (Palomar's runners do) |
| `lib/manifest.mjs` | The manifest definition, and the single place tiers are derived. | No |
| `lib/palomar.mjs` | Asks the registry whether a repository is registered at exactly a commit. | No |
| `intake-check.mjs` | Validates manifests, checks the commit exists, asks the registry. Writes `results/`. | No |
| `ingest.mjs` | Turns results plus named human reviews into contribution entries. Dry run by default. | No |
| `.github/workflows/intake.yml` | The workflow that runs on pull requests to this repository. | No |

## Tier rules (in code, in `lib/manifest.mjs`)

- **Containment**: the default. Anything accepted by the schema.
- **Machine-verified**: the registry holds a registered entry at exactly this repository and commit.
- **Above that**: only a named human review file can raise a result, and only a result the checker accepted. A review can kill
  anything, with a reason. Authors cannot set any of this.

## Limits stated plainly

- A registry entry proves the entry's own Challenge. Whether it equals the Crescent problem's formal statement is a fidelity
  review by a person, so a Machine-verified Crescent page still says no person has reviewed the statement.
- Nothing here has been run inside real GitHub Actions. The two workflows are linted and their YAML parses, and the logic is
  tested (including live against the real registry), but a workflow's first real run will show what a lint cannot.
- The Palomar commit pinned in the contributor template was the head of `PalomarSubmission` main on 2026-11-24. Re-pin from
  Palomar's own instructions before using it.
- No scheduled jobs. A person runs `ingest.mjs` when cutting a release.

## Tests

```
node pipeline/tests/run.mjs          # offline: validation, tier rules, resolver logic against a stub, ingest rules, workflow lint (also run in CI on main)
node pipeline/tests/run.mjs --live   # also asks the real Palomar registry and the GitHub API
```
