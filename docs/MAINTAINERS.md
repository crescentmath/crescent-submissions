# Maintaining this repository

## Required repository settings (do these before accepting any pull request)

A pull request is untrusted input, and for a pull_request event GitHub runs the workflow file from the pull request itself.
The intake workflow's checks stop honest mistakes. These settings are the real controls.

1. **Settings > Actions > General > Fork pull request workflows from outside collaborators:** choose
   "Require approval for all outside collaborators". Read every change under `.github/` and `pipeline/` before approving a run.
2. **Settings > Actions > General > Workflow permissions:** "Read repository contents and packages permissions".
   Leave "Allow GitHub Actions to create and approve pull requests" off.
3. **Settings > Branches > main:** require a pull request, require the "Crescent intake" status check, and restrict who can push.
4. **Settings > Code security:** enable private vulnerability reporting.
5. Keep the repository free of secrets. No workflow here needs one.

## Reviewing a submission

The intake check has already asked the registry whether the commit is registered. What a person adds:

- **Statement fidelity.** Open the problem's pinned formal statement (the `pin` in `registry/problems.json`) and the registry
  entry's Challenge. Do they state the same thing? A registered entry proves its own Challenge, not Crescent's problem.
- **Sources and prior work.** Check what the contributor says they searched, and search once yourself.
- **AI disclosure and failed attempts** are filled in honestly.

Record the outcome as a review file, `reviews/<problem>__<name>.json`:

```json
{ "tier": "reviewed", "reviewer": "your-handle", "date": "2026-11-24", "rubric": { "fidelity": "reviewed" } }
```

`tier` is one of reviewed, audited, released, killed. A review can only raise a result the checker accepted. A review can kill
anything and must give a `reason`. A review needs a named reviewer and a date.

## Cutting a release

Run these by hand. Nothing here runs on a schedule.

1. Run the intake check over all submissions: `node pipeline/intake-check.mjs --problems registry/problems.json --out results`.
2. In the Crescent site repository, ingest with a dry run first, then write:
   `node pipeline/ingest.mjs --results results --submissions submissions --reviews reviews --data data/contributions.json`, then `--write`.
3. Rebuild the site and run its gates, then tag the release.

## The Palomar relationship

Lean verification is done by the Palomar registry, not here. Do not copy its policy into this repository, because a copy goes
stale: link to it. Re-pin the preflight workflow in `templates/contributor-repo` from Palomar's own instructions before each release.
Never complete a contributor's Palomar sign-in for them, and do not let an agent do so.
