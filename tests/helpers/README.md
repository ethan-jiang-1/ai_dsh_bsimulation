# tests/helpers — fixtures and runners

`run.mjs` is the stable, flat API used by the `tests/lib` suites (55 files). It only re-exports the
artifact builders; the implementation lives in `bundle/` so each seam can be
read independently.

| Module | Owns |
|---|---|
| `hash.mjs` | `fileHashes(dir)` — SHA-256 per file, keyed by relative path |
| `legacy.mjs` | `makeLegacy(runDir)` — fill a run, then strip the v8 record fields |
| `paths.mjs` | `ROOT`, `BP`, `at()`; **`tempRoot(prefix)`**, **`tempDir(prefix)`**, **`readText(file)`**, **`writeFile(file, text)`**, and **`write(root, rel, text)`** — the one place a suite gets a throwaway directory or reads/writes a fixture file |
| `bundle/env.mjs` | `ROOT`, `BP`, CLI path, temp workspace + `runs/case-*` run, `workspaceOf`, `bsim`, `withHome` |
| `bundle/basis.mjs` | Basis markdown/json/sources, default B row |
| `bundle/assessment.mjs` | ASSESSMENT and D register, scenarios |
| `bundle/final.mjs` | FINAL sections and evidence headers |
| `bundle/panel.mjs` | panel rubric/verdicts, PEV lane |
| `bundle/candidate.mjs` | candidate plan |
| `bundle/frame.mjs` | H0 frame and confirm |
| `bundle/advance.mjs` | seed/init/advance sequences |

Dependency direction: `env`, `basis`, `assessment`, `panel`, `candidate`,
`final`, `frame` → `advance`. Lower modules never import a higher one.

## See also

- The suite map: [tests/README](../README.md)
- The requirement map: [spec-trace](../../docs/spec-trace.md)

Use `tempDir()`, `readText()`, and `writeFile()` from `paths.mjs`; do not define a local copy. A
suite that needs a *miniature repository* should name its builder for what it
builds (`fixtureRepo()`, as `tests/checks/backlog-new.proc.test.mjs` does), not
`tempRoot()`, so the shared helper and the local one cannot be confused.
