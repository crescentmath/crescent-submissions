# Security

This repository's job is to read submission manifests as data and ask a public registry about them. It runs no contributor code.

## Reporting a problem

Please use GitHub's private vulnerability reporting for this repository (Security tab, "Report a vulnerability"). Do not open a
public issue for a vulnerability.

## What counts

- A way for a pull request to make the intake workflow execute code the contributor wrote.
- A way to make the intake check report a result as verified when the registry does not say so.
- A way to set a tier, a rubric state or a claim line from a manifest.
- Anything that leaks a token or a secret. The workflows are meant to run with read-only permissions and no secrets.
