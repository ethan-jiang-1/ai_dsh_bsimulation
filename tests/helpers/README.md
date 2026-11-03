# tests/helpers — fixtures and runners

`run.mjs` is the stable, flat API used by the `tests/lib` suites (55 files). It only re-exports the
artifact builders; the implementation lives in `bundle/` so each seam can be
read independently.

| Module | Owns |
|---|---|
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
