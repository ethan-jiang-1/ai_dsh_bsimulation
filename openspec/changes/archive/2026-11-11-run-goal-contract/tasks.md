# Tasks

## 1. Goal evidence

- [x] 1.1 Add a failing fixture where a closed Lead log has no goal; run `node --test tests/lib/evidence/trace.test.mjs`.
- [x] 1.2 Record `goal/change` in `summarizeSessionLog`/`traceFacts`/`traceRun`/`freezeTraceSummary`; verify the goal is visible in `bsim trace --json`.
- [x] 1.3 Require the goal at close in `checkTrace`; verify a missing/active goal fails and a complete goal passes.
- [x] 1.4 Add the create/complete/block contract to the intake/simulate/deliver skills and the Lead persona; verify the skill/preset tests.

## 2. Docs and closeout

- [x] 2.1 Update `docs/design/60`, `docs/design/70`, `docs/design/15`, and `docs/decisions.md`; verify docs-links/terms.
- [x] 2.3 Run `pnpm test`/`pnpm verify` and fill the Delivery Record.

## Workflow follow-up

- Add the `docs/spec-trace.md` rows after archive; verify `tests/contracts/spec-trace.test.mjs`.
- Regenerate `_dist/` after the archive and run the full `pnpm verify`/`pnpm test`.

## Delivery Record

- 外部行为: a run creates one goal at the first human turn; the goal yields at H0/H1/H2, completes at publish, and blocks only on a concrete hard stop; a closed run without a terminal goal fails the trace gate.
- 影响面: Lead goal lifecycle, skills/persona, trace summary/gate, docs/decisions; no state format change.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/evidence/trace.test.mjs` (22 pass); `pnpm openspec:check` PASS; `pnpm verify:fast` PASS. The full verify/test and `_dist` regeneration run at closeout.
- 未执行的检查: full `pnpm verify`/`pnpm test` after the archive and artifact regeneration; spec-trace rows after archive.

## Deviation Register

- deviation: spec-trace rows and `_dist` regeneration land after archive; basis: the proof-row test reads current specs and the artifact is generated from a clean source tree; landing: same closeout.
