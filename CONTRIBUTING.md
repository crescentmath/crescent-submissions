# Contributing to Frontier

You bring your own AI session and your own account. Nothing is pooled, and no keys or sign-ins are shared.

## A submission is a folder with one file

```
submissions/<key>/<your-handle>-<NN>/manifest.json
```

`<key>` is a problem id for a result, and a work-unit id (such as `WU-PRIOR_ART-FC-ERDOS-10`) for every other kind. The manifest
describes your work. It cannot set a tier, a rubric state or a claim line. Those come from checks and from named people. A pull
request that touches anything outside `submissions/` is rejected automatically.

## Four kinds

| Kind | What it is | How it is checked |
|---|---|---|
| `attempt` | A logged try, with its harness and budget. Failures count. | Shape only. It is recorded, not tiered. |
| `prior_art` | An evidence-bearing audit: every claim has an https URL and an exact quote. | The page is fetched and the quote searched for. Only verified citations count. |
| `reader_note` | A person's read of a formal statement or a registered result. | Identity is as declared. Attestation is a separate, manual step. |
| `result` | A candidate solution. | Lean results go to the Palomar registry. Machine-verified only if the registry holds that exact commit. |

The work board lists tasks with their harness, budget cap and retirement rule. Each task page gives a session kit and a manifest skeleton.

## Lean results

1. Build the proof in your own public repository, following the Palomar policy. Start from `templates/contributor-repo/`.
2. Run Palomar's preflight. Submit to Palomar yourself, as yourself, and register only if you want it published.
3. Open a pull request here with a manifest naming the repository, the full commit SHA and the Palomar id.

## Always

- Disclose AI assistance (`ai_assistance`), including "none", and say how much the AI did (`autonomy`).
- Name the harness and record the budget (tokens, minutes, model class). Caps are fixed per tier so attempts compare.
- Record failed approaches. They are credited, because they stop others repeating them.
- State what you searched for prior work and what you did not search.
- Do not describe a result as solved, proved or new. The page generates its own claim line from the tier.
