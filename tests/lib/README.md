# tests/lib — keyless logic, grouped by concern

Seven concern groups, one file per seam. A flat `tests/lib/*.spec.mjs` is
rejected by the layout guard; add a new suite to the group that owns the
behavior, then register it here and in `docs/spec-trace.md`.

| Dir | Suites | Owns |
|---|---|---|
| `state/` | `state`, `lock-internals`, `run`, `phase-graph`, `human-control`, `on-demand`, `navigation`, `hitl`, `comparison-set`, `adoption-guard`, `failure-rerun`, `h2-no-candidate`, `review-route` | phases, state writer, route, HITL, rerun |
| `gates/` | `gates`, `artifact-gates`, `grammar-corpus`, `brief`, `candidate-plan`, `did-settlement`, `frame-binding`, `iteration-binding`, `comparison-round`, `pev-contract`, `agent-pack`, `publish`, `present-receipt`, `scenario`, `sources`, `posture` | run gates and artifact contracts |
| `evidence/` | `trace`, `trace-run`, `session-log`, `session-adapter`, `replay`, `research`, `egress` | trace, log adapter, replay, research |
| `case/` | `pack-id`, `compat`, `portability`, `case-tar`, `case-archive`, `case-export`, `adopt` | identity, portability, archive/export, staged adopt |
| `host/` | `host-apply`, `host-directory`, `host-publish`, `host-receipt`, `host-session-link`, `host-workspace` | host-half wiring |
| `cockpit/` | `cockpit`, `cockpit-cases`, `cockpit-process`, `new-case`, `run-settings` | projection, documents, new-case entry, settings mapping |
| `core/` | `document`, `paths`, `md`, `permissions`, `isolation`, `calc`, `run-record`, `env`, `bp-source`, `pack` | the artifact grammar, containment, shared helpers, safety, one-page pack |

All files carry a lane suffix (`.spec.mjs` in-process, `.e2e.mjs` when they spawn `bsim`) and run from the repository root:

```sh
pnpm test
```

Which requirement each file proves: [docs/spec-trace.md](../../docs/spec-trace.md).
The suite map, fixtures, and helpers: [tests/README](../README.md).

## See also

- The requirement map: [spec-trace](../../docs/spec-trace.md)
- The dev gates: [checks/README](../../checks/README.md)
- The code map: [src/README](../../packages/bizsim-pack/src/README.md)

## Suites that drive the CLI

`lib/` names the **subject** under test, not the mechanism: a rule that lives in
`lib/` is still a library rule when the only public door is the command line.
These suites spawn `bsim` (or a shell) instead of importing a module, so they are
slower and they can fail for environment reasons. The list is checked against the
source by `tests/contracts/doc-structure.spec.mjs`; a suite that starts spawning
the CLI without appearing here fails the suite.

- `state/human-control`, `state/comparison-set`, `state/failure-rerun`,
  `state/h2-no-candidate`, `state/adoption-guard`, `state/navigation`,
  `state/on-demand`
- `gates/did-settlement`, `gates/iteration-binding`, `gates/agent-pack`,
  `gates/candidate-plan`, `gates/brief`, `gates/comparison-round`,
  `gates/pev-contract`
- `evidence/research`, `evidence/session-adapter`
- `case/compat`, `case/portability`
- `cockpit/cockpit-cases`
- `core/isolation`, `core/pack`
