# tests/lib — keyless logic, one file per seam

Flat by design: each file is one capability seam, and the file name is the
index. Moving these 43 files into subdirectories would churn every path in
[`docs/spec-trace.md`](../../docs/spec-trace.md) for a discovery gain this table
already provides. A future split needs its own change.

| Concern | Files |
|---|---|
| Run state and phases | `state`, `run`, `run-record`, `phase-graph`, `human-control`, `on-demand`, `navigation`, `hitl`, `failure-rerun`, `h2-no-candidate` |
| Gates and evidence | `gates`, `artifact-gates`, `brief`, `candidate-plan`, `did-settlement`, `frame-binding`, `iteration-binding`, `agent-pack`, `publish`, `present-receipt` |
| Basis, sources, scenarios, research | `sources`, `scenario`, `calc`, `research`, `egress` |
| Case identity and portability | `pack-id`, `compat`, `portability`, `case-tar` |
| Host half | `host-apply`, `host-directory`, `host-publish`, `host-receipt` |
| Trace and session log | `trace`, `trace-run`, `session-log`, `session-adapter` |
| Cockpit | `cockpit`, `cockpit-cases`, `cockpit-process` |
| Core and safety | `md`, `permissions`, `isolation` |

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
