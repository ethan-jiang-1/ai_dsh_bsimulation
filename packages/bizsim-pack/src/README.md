# src — code map (read one group, not the tree)

> Read when: you need to place a change in the pack's host half or libraries.

The pack is source-mode: no build step. Start at the smallest entry that owns the
behavior, then follow its imports; do not read all of `src/`.

| Start here | When |
|---|---|
| `index.js` | host half: present receipts, HITL answerer, web egress, cockpit route mount |
| `lib/state.mjs` + `lib/check.mjs` | run state, transitions, gate registry |
| `scripts/bsim/cli.mjs` | product CLI; commands orchestrate, `lib/` owns logic |
| `client/client.js` | prebuilt browser bundle; see [client/README](client/README.md) |
| `cockpit/projection.mjs` | read-only case projection for the two UI surfaces |
| `cockpit/new-case.mjs` | host entry that creates a case under the configured root and runs `initRun` |

## lib — pure Node modules

| Group | Modules | Owns |
|---|---|---|
| Run state | `state.mjs`, `check.mjs`, `init.mjs`, `ledger.mjs`, `decisions.mjs`, `digest.mjs`, `paths.mjs` | phases, one writer, decisions, init, canonical paths |
| Gates | `gates/*.mjs` (one file per gate) | the run-gate checks; registry is `check.mjs` |
| Case identity | `pack-id.mjs`, `compat.mjs`, `case-export.mjs`, `case-tar.mjs`, `case-archive.mjs` | pack identity, accept/migrate, export/import, archive |
| Delivery | `publish.mjs`, `brief.mjs` (public facade), `brief-core.mjs`, `brief-readiness.mjs`, `brief-render.mjs`, `pack.mjs`, `manual.mjs` | FINAL/publish readiness, brief schema/validation, derived readiness, rendering, one-page pack, run-manual drift |
| Navigation | `navigation.mjs` | `CURRENT.md`, route-aware entry skill |
| Evidence | `session-log.mjs`, `trace.mjs`, `present-receipt.mjs` | log adapter, derived TRACE, portable receipt |
| Method | `research.mjs`, `calc.mjs`, `md.mjs` | approved research, formula registry, markdown helpers |

`gates/` is the only subdirectory: a gate is one file because each is an
independently testable red/green contract. Do not add a module for a helper that
one file uses twice.

## Other halves

| Dir | Role |
|---|---|
| `cockpit/` | `projection.mjs` (read model), `routes.mjs` (three read-only routes), `cases.mjs`, `process.mjs` |
| `hitl/` | `answers.mjs` (run-scoped H0 answers), `egress.mjs` (restricted/secret source guard) |
| `host/` | `receipts.mjs` (host half writes `logs/present.jsonl`), `session-link.mjs` (auto-links a `session/created` event through the bsim writer), `workspace.mjs` (resolves and binds the session's run bundle) |

`client/client.js` is a single prebuilt loader wrapper; its source map and UI
rules live in [client/README](client/README.md) and
[40-cockpit](../../../docs/design/40-cockpit.md). The module exports are pinned by
`tests/contracts/module-surface.test.mjs`; the map is checked for completeness by
`tests/contracts/doc-structure.test.mjs`.

## See also

- The layering: [10-architecture](../../../docs/design/10-architecture.md)
- The dev loop: [60-dev-loop](../../../docs/guides/60-dev-loop.md)
- The CLI commands: [`scripts/bsim/commands`](../scripts/bsim/commands)
- Tests by face: [tests/README](../../../tests/README.md)
