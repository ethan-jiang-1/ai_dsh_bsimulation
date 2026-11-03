# tests/lib — keyless logic, grouped by concern

Seven concern groups, one file per seam. A flat `tests/lib/*.test.mjs` is
rejected by the layout guard; add a new suite to the group that owns the
behavior, then register it here and in `docs/spec-trace.md`.

| Dir | Suites | Owns |
|---|---|---|
| `state/` | `state`, `run`, `phase-graph`, `human-control`, `on-demand`, `navigation`, `hitl`, `comparison-set`, `adoption-guard`, `failure-rerun`, `h2-no-candidate`, `review-route` | phases, state writer, route, HITL, rerun |
| `gates/` | `gates`, `artifact-gates`, `brief`, `candidate-plan`, `did-settlement`, `frame-binding`, `iteration-binding`, `comparison-round`, `agent-pack`, `publish`, `present-receipt`, `scenario`, `sources` | run gates and artifact contracts |
| `evidence/` | `trace`, `trace-run`, `session-log`, `session-adapter`, `replay`, `research`, `egress` | trace, log adapter, replay, research |
| `case/` | `pack-id`, `compat`, `portability`, `case-tar`, `case-archive`, `case-export` | identity, portability, archive/export |
| `host/` | `host-apply`, `host-directory`, `host-publish`, `host-receipt`, `host-session-link`, `host-workspace` | host-half wiring |
| `cockpit/` | `cockpit`, `cockpit-cases`, `cockpit-process`, `new-case` | projection, documents, new-case entry |
| `core/` | `md`, `permissions`, `isolation`, `calc`, `run-record`, `env`, `bp-source`, `pack` | shared helpers, safety, one-page pack |

All files carry the `.test.mjs` suffix and run from the repository root:

```sh
pnpm test
```

Which requirement each file proves: [docs/spec-trace.md](../../docs/spec-trace.md).
The suite map, fixtures, and helpers: [tests/README](../README.md).

## See also

- The requirement map: [spec-trace](../../docs/spec-trace.md)
- The dev gates: [checks/README](../../checks/README.md)
- The code map: [src/README](../../packages/bizsim-pack/src/README.md)
