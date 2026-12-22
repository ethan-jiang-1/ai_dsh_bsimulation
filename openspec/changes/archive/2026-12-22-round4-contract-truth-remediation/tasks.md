# Tasks

## 1. Regressions and fixes

- [x] 1.1 BUG-942 — `tests/lib/cockpit/routes-adversarial.spec.ts :: GET /bizsim/run-settings refuses a missing workspace portably`.
- [x] 1.2 BUG-945 — `tests/lib/gates/artifact-gates.spec.ts :: panel gate accepts ordinary unanimous approval and rejection wording`.
- [x] 1.3 BUG-949 — `tests/lib/method/multi-period-cashflow.spec.ts :: multi-period-cashflow rejects a period-qualified model currency`.
- [x] 1.4 BUG-950 — `tests/lib/gates/artifact-gates.spec.ts :: PEV anti-tamper rejects a bounded for-loop write to VALIDATE`.
- [x] 1.5 BUG-953 — `tests/lib/gates/round4-field-semantics.spec.ts :: sources gate reads D-* evidence_refs by header after column reorder`.
- [x] 1.6 BUG-954 — `tests/lib/run/ingest.spec.ts :: CSV and XLSX folder ingestion preserves columns past 64`.
- [x] 1.7 BUG-955 — `tests/lib/gates/round4-field-semantics.spec.ts :: numeric recommended option resolves to its label in brief and cockpit`.
- [x] 1.8 BUG-957 — `tests/lib/gates/sources.spec.ts :: coverage route values require an exact closed value and dated revisit`.
- [x] 1.9 BUG-959 — `tests/lib/gates/round4-field-semantics.spec.ts :: projection reports brief gate errors when the rendered brief is stale`.
- [x] 1.10 BUG-960 — `tests/lib/gates/round4-field-semantics.spec.ts :: FINAL checks D-IDs in every Evidence map column`.
- [x] 1.11 BUG-961 — `tests/lib/gates/round4-field-semantics.spec.ts :: FINAL rejects a directory named as evidence`.
- [x] 1.12 BUG-963 — `tests/lib/run/ingest.spec.ts :: short text-layer PDF is not misclassified as an image-only scan`.
- [x] 1.13 BUG-964 — `tests/lib/evidence/trace.spec.ts :: trace gate rejects catalogued child with unreadable or missing log`.
- [x] 1.14 BUG-965 — `tests/lib/gates/round4-field-semantics.spec.ts :: decision pack degrades when brief gate rejects a FINAL placeholder`.
- [x] 1.15 BUG-966 — `tests/cli/commands.spec.ts :: pack --json with --out honors the output and refuses an in-case target`.
- [x] 1.16 BUG-967 — `tests/contracts/stage-spine.spec.ts :: an answered review route is blocked on Decide rather than Review`.
- [x] 1.17 Implement minimal owner fixes; preserve positive/boundary controls.
- [x] 1.18 Run targeted suites, typecheck, full routed verification; collect per-card prove-red evidence.

## 2. Sighting

- [x] 2.1 Real entry: exported gate/projection/store functions and real CLI on seeded cases; outputs in runtime/tmp/round4-hunt/ and runtime/logs/remediation-*.log.
- [x] 2.2 Falsifier: revert each card's fix hunk; named regression must red; restore it.

## Delivery Record

- 外部行为: invalid contract facts are rejected or reported; valid input and authoritative boundary semantics are preserved.
- 影响面: `_backlog/bugs/BUG-942-run-settings-get-leaks-absolute-workspace.md`, `_backlog/bugs/BUG-945-panel-rejects-unanimous-approves-prose.md`, `_backlog/bugs/BUG-949-cashflow-period-unit-currency-mismatch.md`, `_backlog/bugs/BUG-950-pev-loop-variable-masks-lead-tamper.md`, `_backlog/bugs/BUG-953-sources-gate-reads-evidence-by-position.md`, `_backlog/bugs/BUG-954-ingest-columns-truncated-without-note.md`, `_backlog/bugs/BUG-955-numeric-recommended-not-rendered.md`, `_backlog/bugs/BUG-957-coverage-route-prefixes-pass.md`, `_backlog/bugs/BUG-959-stale-brief-projection-omits-gate-errors.md`, `_backlog/bugs/BUG-960-final-evidence-column-unresolved-did.md`, `_backlog/bugs/BUG-961-final-evidence-directory-accepted.md`, `_backlog/bugs/BUG-963-short-text-pdf-misclassified-scanned.md`, `_backlog/bugs/BUG-964-trace-omits-unreadable-extra-child.md`, `_backlog/bugs/BUG-965-pack-ignores-brief-placeholder-rejection.md`, `_backlog/bugs/BUG-966-pack-json-ignores-out.md`, `_backlog/bugs/BUG-967-blocked-reviewed-route-shown-at-review.md`, `checks/mutants/baseline.json`, `packages/bizsim-pack/scripts/bsim/commands/pack.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `tests/cli/commands.spec.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/evidence/trace.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/round4-field-semantics.spec.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/lib/run/ingest.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate validation / projection truth / data loss / CLI option / UI derivation
- 选层理由: seeded real gate/CLI/exported-function seams observe the exact contract without browser overhead.
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings` (receipt HIT); `pnpm test:spec` (receipt HIT); `pnpm test:e2e` (receipt HIT); `pnpm test:checks` (receipt HIT); `pnpm test:client:whole` (receipt HIT); `pnpm test:page` (receipt HIT)
- 证据坐标: named regressions and per-card reverse patches; runtime probe logs for BUG-950/964; logs runtime/logs/remediation-*.log
- 先红检查: each regression fails before its production hunk and passes after; see per-card red/green logs.
- 未执行的检查: none
- 归属文件: `_backlog/bugs/BUG-942-run-settings-get-leaks-absolute-workspace.md`, `_backlog/bugs/BUG-945-panel-rejects-unanimous-approves-prose.md`, `_backlog/bugs/BUG-949-cashflow-period-unit-currency-mismatch.md`, `_backlog/bugs/BUG-950-pev-loop-variable-masks-lead-tamper.md`, `_backlog/bugs/BUG-953-sources-gate-reads-evidence-by-position.md`, `_backlog/bugs/BUG-954-ingest-columns-truncated-without-note.md`, `_backlog/bugs/BUG-955-numeric-recommended-not-rendered.md`, `_backlog/bugs/BUG-957-coverage-route-prefixes-pass.md`, `_backlog/bugs/BUG-959-stale-brief-projection-omits-gate-errors.md`, `_backlog/bugs/BUG-960-final-evidence-column-unresolved-did.md`, `_backlog/bugs/BUG-961-final-evidence-directory-accepted.md`, `_backlog/bugs/BUG-963-short-text-pdf-misclassified-scanned.md`, `_backlog/bugs/BUG-964-trace-omits-unreadable-extra-child.md`, `_backlog/bugs/BUG-965-pack-ignores-brief-placeholder-rejection.md`, `_backlog/bugs/BUG-966-pack-json-ignores-out.md`, `_backlog/bugs/BUG-967-blocked-reviewed-route-shown-at-review.md`, `checks/mutants/baseline.json`, `packages/bizsim-pack/scripts/bsim/commands/pack.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `tests/cli/commands.spec.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/evidence/trace.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/round4-field-semantics.spec.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/lib/run/ingest.spec.ts`

## Deviation Register

- none: no contract or scope change.
