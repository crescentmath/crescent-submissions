# Contributor repository template (Lean)

Use this when you have a Lean proof of a statement that a Crescent problem points at.

**Crescent does not verify Lean proofs.** The Palomar registry does, with Comparator and an independent kernel checker, and it
is what the formal-conjectures project asks research proofs to link to. Crescent reads the registry's public record and shows
the result. Do not trust a Crescent page for a verdict the registry has not given.

## What goes in this repository

| File | Role |
|---|---|
| `Challenge.lean` | The statement of record, kept small enough for a reader to audit. For a formal-conjectures problem it is that problem's formal statement with `sorry`, taken at a pinned commit of `google-deepmind/formal-conjectures`. |
| `Solution.lean` | The same declarations, with real proofs. |
| `comparator.json` | Names the two modules, the theorems to compare, and the permitted axioms. The example here is the shape in the Comparator README. |
| `formalization.yaml` | Palomar's required self-report. Use the upstream spec: https://github.com/mathlib-initiative/formalization.yaml |
| `.github/workflows/palomar-preflight.yml` | Palomar's reusable preflight, pinned. Read its header before using it. |

The exact requirements (the `module` keyword, line caps, permitted axioms, what review looks for, what Palomar will not index)
are in Palomar's policy. They are deliberately not copied here, because a copy goes stale:
https://github.com/PalomarRegistry/PalomarPolicy/blob/main/CONTRIBUTING.md

## The path, in order

1. Prepare the repository as the policy describes and push a commit. Note the full 40-character SHA.
2. Run the **Palomar preflight** workflow from the Actions tab. Proceed only if its report says `status: pass`.
3. Submit to Palomar **yourself**, signed in as yourself. Do not give an agent your sign-in, and do not let one complete the
   browser flow for you: the record would say a person authorised something that a person did not. Read the review. Register
   only if you want the record published, because registration is public and permanent.
4. Open a pull request to the Crescent submissions repository with a manifest that names your repository, the commit, and the
   Palomar id. Crescent's intake then asks the registry whether that exact commit is registered. Your claim is not trusted;
   the registry's answer is.

## Honest limits

- A registry entry proves the entry's own Challenge. Whether that Challenge equals the Crescent problem's formal statement is a
  fidelity review done by a person. Until then the Crescent page says so.
- Palomar does not index purported solutions of famous open problems without a careful comparison with the standard
  conjecture, a literature account and an honest statement of any gap. Formal correctness alone is not enough.
- Nothing in this template has been run by Crescent. Run the preflight yourself.
