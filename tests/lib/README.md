# tests/lib — keyless logic, grouped by the source map

Six groups, one file per seam. The group names are the six rows of
[`src/README`](../../packages/bizsim-pack/src/README.md)'s lib table: the test
tree borrows the source's vocabulary instead of inventing a fourth one. A flat
suite directly under `tests/lib/` (`tests/lib/<name>.spec.ts`) is rejected by the layout guard; so is a directory that is
neither a lib group nor a declared carrier (`host/` `cockpit/` own `src/host` and
`src/cockpit` until the carrier stage lifts them to `tests/`). Add a new suite to
the group that owns the behavior, then register it here and in
[docs/reference/spec-trace.md](../../docs/reference/spec-trace.md).

| Dir | Suites | Owns |
|---|---|---|
| `run/` | `state`, `state-narrowing`, `schema-corpus`, `transaction-matrix`, `lock-internals`, `phase-graph`, `run`, `run-record`, `run-settings`, `decision-idempotency`, `posture`, `paths`, `permissions`, `isolation`, `bp-source`, `navigation`, `human-control`, `human-ask-receipts-v14`, `on-demand`, `comparison-set`, `adoption-guard`, `failure-rerun`, `h2-no-candidate`, `review-route`, `ingest`, `round1-untrusted-input-containment`, `round1-protocol-evidence`, `round1-cli-deployment-trace`, `state-sequence-invariants`, `round2-containment-residuals`, `round2-parser-budgets`, `round2-question-roundtrip`, `round2-read-containment`, `round2-rerun-transaction`, `round2-writer-roundtrip`, `round8-ingest-truth`, `write-path-atomicity` | phases, state writer, schema corpus, route, run settings, decision idempotency, containment, HITL routing, rerun, intake ingest & conversion |
| `gates/` | `gate-strength`, `gates`, `artifact-gates`, `adversarial-matrix`, `bilingual-gates`, `grammar-corpus`, `grammar-combinatorial`, `brief`, `brief-parser`, `brief-v13-crosscheck`, `render-and-diff-coverage`, `drifted-host-coverage`, `review-tamper-audit-v14`, `candidate-plan`, `did-settlement`, `frame-binding`, `iteration-binding`, `comparison-round`, `pev-contract`, `agent-pack`, `scenario`, `sources`, `basis-v13`, `round1-artifact-grammar-gates`, `hostile-artifact-matrix`, `round2-gate-totality`, `round2-brief-roundtrip`, `round4-field-semantics`, `structure-question-throw`, `round7-gates-and-unit`, `round8-state-gates-truth` | run gates and artifact contracts |
| `case/` | `pack-id`, `shipped-surface`, `compat`, `portability`, `case-tar`, `case-archive`, `case-export`, `adopt`, `pack-accept-edge-paths` | identity, portability, archive/export, staged adopt |
| `delivery/` | `pack`, `executive-brief-export`, `publish` | one-page pack, pure bilingual clean executive exporter, and FINAL/publish readiness |
| `evidence/` | `trace`, `trace-run`, `session-log`, `session-log-cost`, `session-adapter`, `replay`, `present-receipt`, `subagent-receipt`, `trajectory-diagnose`, `trajectory-interrupted`, `parse-budget` | trace, log adapter (including what a lookup pays to read), replay, portable receipt, strict zero-dependency subagent receipt schema/validator, multi-role trajectory diagnosis, shared parser byte/step budget & bounded zstd iterator |
| `method/` | `document`, `md`, `read`, `calc`, `basis-admission`, `whatif-scenarios`, `research`, `simulation-methods`, `multi-period-cashflow`, `round1-numeric-truth` | the artifact grammar, read containment/result contract, the formula registry & 5-state calc admission, multi-scenario `what-if` evaluation & reconciliation, approved research, three-layer simulation method registries, and the `multi-period-cashflow` engine, gate, and brief contracts |
| `host/` | `session-trace-contract`, `ask-receipts`, `host-apply`, `host-credentials`, `host-default-workspace`, `host-directory`, `host-publish`, `host-receipt`, `host-reanchor-and-breaker`, `host-role-guards`, `host-session-link`, `host-trace-log`, `host-typed-tools`, `host-workspace`, `host-workspace-edge-paths`, `retry-breaker-edge-paths`, `doctor-bundle-patches`, `dsh-agent-loop-host`, `round2-takeover-journal`, `round7-host-fences` | host-half wiring, DSH-native Lead case anchor (`T-012`), non-mutating retry circuit breaker (`R-006`), monotonic 5-role `ctx.tools.guard()` containment, Lead-only case-scoped host typed tools (`bizsim_calc`/`bizsim_state`/`bizsim_check`), real DSH AgentLoop turn hooks, native trace logging/exporter, default workspace bootstrap, and credential inheritance |
| `cockpit/` | `cockpit`, `cockpit-blocked`, `cockpit-cases`, `cockpit-process`, `consistency-oracle`, `brief-readiness`, `reachability`, `cases-current-run`, `new-case`, `retired-entry-carrier`, `routes-adversarial`, `routes-contract-hardening`, `routes-fault-injection`, `routes-fifo`, `cases-ledger-attribution`, `intake-import`, `projection-v9`, `projection-wire-contract`, `round1-cockpit-truth-boundaries`, `process-detail-portability`, `round2-projection-truth`, `round7-cockpit-and-client`, `round8-cockpit-truth`, `specimen` | projection, documents, bidirectional validator↔renderer reachability, Cases current-run binding, new-case entry, adversarial route/disk & FIFO refusal persistence, the coded-refusal and verb-guard contract of every read route, intake import route, v9 middle-state projection, the legal wire-JSON characterisation snapshot, bundled read-only specimen resolution & containment |

`tests/hitl/` holds the HITL suites (`hitl`, `egress`, `write-fence-matrix`, `checkpoint-ask-guard`, `bash-differential`, `guard-contract`): they prove
`src/hitl`, so neither `run/` nor `evidence/` owns them.

Every suite carries a lane suffix (`.spec.ts` in-process, `.e2e.ts` when they spawn
`bsim`) and run from the repository root:

```sh
pnpm test
```

Which requirement each file proves: [docs/reference/spec-trace.md](../../docs/reference/spec-trace.md).
The suite map, fixtures, and helpers: [tests/README](../README.md).

## See also

- The requirement map: [spec-trace](../../docs/reference/spec-trace.md)
- The dev gates: [checks/README](../../checks/README.md)
- The code map: [src/README](../../packages/bizsim-pack/src/README.md)

## Suites that drive the CLI

The directory names the **subject** under test, not the mechanism: a rule that
lives in a lib group is still a library rule when the only public door is the
command line.
These suites spawn `bsim` (or a shell) instead of importing a module, so they are
slower and they can fail for environment reasons. The list is checked against the
source by `tests/contracts/doc-structure.spec.ts`; a suite that starts spawning
the CLI without appearing here fails the suite.

- `run/adoption-guard`, `run/comparison-set`, `run/failure-rerun`, `run/round2-parser-budgets`,
  `run/h2-no-candidate`, `run/human-control`, `run/isolation`, `run/navigation`,
  `run/on-demand`, `run/round1-cli-deployment-trace`,
  `run/round1-untrusted-input-containment`, `run/state`, `run/write-path-atomicity`
- `gates/did-settlement`, `gates/iteration-binding`, `gates/agent-pack`,
  `gates/candidate-plan`, `gates/brief`, `gates/comparison-round`,
  `gates/pev-contract`, `gates/basis-v13`, `gates/brief-v13-crosscheck`, `run/human-ask-receipts-v14`
- `method/research`, `method/basis-admission`, `method/whatif-scenarios`, `evidence/session-adapter`
- `case/compat`, `case/portability`, `case/shipped-surface`
- `cockpit/cockpit`, `cockpit/cockpit-cases`, `cockpit/new-case`, `cockpit/retired-entry-carrier` (spawns `git ls-files`, not `bsim`), `cockpit/routes-fifo`
- `delivery/pack`
