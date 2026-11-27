# Frontier submissions

Intake for **Frontier**, an open problem library where people spend their own AI sessions on open problems, machines check what
can be checked, people review what cannot, and dead ends stay on the record.

> **Status: preview.** The site is not public yet and this repository is not accepting submissions until a maintainer says so.
> Frontier is a working name.

## What happens to a submission

```
your repo ──> Palomar's preflight (in your repo) ──> Palomar registry (you sign in, you choose to register)
     └── pull request here: submissions/<problem>/<handle>-NN/manifest.json
              └── intake check: reads the manifest as data, asks the registry's public JSON
                       └── Machine-verified only if the registry holds that exact commit
```

- **Frontier does not run Lean.** The [Palomar registry](https://palomar-registry.org) does, using Comparator and an
  independent kernel check. Frontier reads what the registry published.
- **Nothing a contributor wrote is executed.** The intake check parses JSON and calls public APIs.
- **You cannot set a tier.** Tiers come from the checker and from named reviewers. The claim line on each contribution page is
  generated from the tier.
- A registry entry proves *its own* Challenge. Whether that equals Frontier's problem statement is a person's review.

## Contribute

Read [CONTRIBUTING.md](CONTRIBUTING.md). Start from [templates/contributor-repo](templates/contributor-repo). Disclose AI assistance
in every manifest, and record failed attempts: they are credited.

## Maintain

See [docs/MAINTAINERS.md](docs/MAINTAINERS.md) for the required repository settings. Architecture is in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Develop

```
node pipeline/tests/run.mjs          # offline
node pipeline/tests/run.mjs --live   # also asks the real Palomar registry and the GitHub API
```

Node 20 or newer. No dependencies.

## Licence

MIT, see [LICENSE](LICENSE). Contributions to `submissions/` carry the licence named in their manifest.

<!-- intake test: this line is outside submissions/ -->
