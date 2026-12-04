# Tasks

## 1. Brief validation and render safety fixes

- [x] 1.1 Add failing regression tests first in `tests/lib/gates/brief.e2e.mjs` for `BUG-498`, `BUG-507`, and `BUG-508` (3/3 observed RED).
- [x] 1.2 Implement condition-status path exemption, scalar HTML-comment rejection, `writeBrief` `readRegion` post-check, `validateChange`/`validateAgainst`/`validateProvenance` hardening, and `brief-render`/`brief-readiness` `state` wiring.
- [x] 1.3 Update OpenSpec docs, bug cards (`已落修` + exact reverse patches), and suite census.

## 2. Sighting

- [x] 2.1 Real entry: `writeBrief(runDir)` / `validateBrief(brief, { runType, state })` inspected in `tests/lib/gates/brief.e2e.mjs`.
- [x] 2.2 Falsifier: verified `pnpm backlog:prove-red` on `BUG-498`, `BUG-507`, and `BUG-508` reproduces RED and returns GREEN.

## Delivery Record

- 外部行为: `conditions[].status: "pending"` validates cleanly, scalar HTML comment delimiters (`<!--` / `-->`) fail before touching managed markdown regions, and object `change[].effect`, empty `{}` in `against`, and stale `source_iteration` fail validation.
- 影响面: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `tests/lib/gates/brief.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / gate / document region corruption
- 选层理由: `.e2e.mjs` exercises `validateBrief` and transactional `writeBrief` over real case directories without spawning an external DSH daemon.
- 台阶: 2
- 实际跑了什么: `tests/lib/gates/brief.e2e.mjs` (+ 9 brief/gate/cockpit/delivery/defensive suites), `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red` on BUG-498, BUG-507, BUG-508.
- 证据坐标: `tests/lib/gates/brief.e2e.mjs` (`validateBrief allows condition status pending...`, `validateBrief and writeBrief reject HTML comment delimiters...`, `validateBrief rejects object change effect...`)
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="condition status pending|HTML comment delimiters|object change effect" tests/lib/gates/brief.e2e.mjs` -> 3/3 fail before fix.
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, and `pnpm test:mutants` deferred to end-of-batch final settlement.

## Deviation Register

- none: all three bugs share one `artifacts/decision-brief` validation/render boundary and are verified through `.e2e.mjs` and `prove-red`.
