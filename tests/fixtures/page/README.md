# P3a page fixture

Sanitized session fixtures for `probes/e2e/dsh-page.mjs` and cold-session
exploratory probes, regenerated from a keyless DSH `0.2.2-rc.5` `lead` replay run
and verified against DSH's `restoreReleasedV4Artifact` (`tests/checks/e2e/page-fixture.test.mjs`).
They contain no business secrets, raw UUID session ids, or credentials. `dsh-page.mjs`
rewrites the session id, cwd, title, `workingDirectory`, and the inbox prompt to its
temporary case before starting DSH. The log is **multi-frame**: the header is one zstd
frame and the body is another; a single-frame log is rejected as a corrupt header.

- `session.v4.jsonl.zstd` — DSH v4 session log (`agentPreset: "lead"`); placeholder cwd.
- `session-cache.json` — the matching projection cache record (version 7).

The cache fields matter: a copied session appears in the sidebar only when both
`identity.cwd` and `rows.workingDirectory.val` point at the selected workspace.
