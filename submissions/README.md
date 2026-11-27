# submissions/

One folder per submission: `submissions/<key>/<handle>-<NN>/manifest.json`.

For a `result` the `<key>` is a problem id from `registry/problems.json`. For an `attempt`, `prior_art` or `reader_note` it is a
work-unit id from `registry/work-units.json`. The folder name and the manifest must agree.
Fields are defined in `pipeline/lib/manifest.mjs`. Unknown fields are rejected.

Example manifest (Lean family):

```json
{
  "schema": "frontier-submission/1",
  "problem": "FC-ERDOS-10",
  "verifier": "lean",
  "contributor": "your-handle",
  "orcid": null,
  "claimed_tier": "containment",
  "repository": "owner/name",
  "commit": "0000000000000000000000000000000000000000",
  "palomar_id": null,
  "preflight_run": null,
  "files": ["Challenge.lean", "Solution.lean", "comparator.json", "formalization.yaml"],
  "prior_art_notes": "What you searched, and what you did not.",
  "limits": "What was not checked.",
  "failed_attempts": "Approaches that failed, and why.",
  "ai_assistance": "Model and tools used, or none.",
  "license": "CC-BY-4.0",
  "created": "2026-11-24"
}
```

The commit above is a placeholder and will not resolve. Replace it with a real one.
