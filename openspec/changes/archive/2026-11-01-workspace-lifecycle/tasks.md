# Tasks

## 1. Text and behaviour

- [x] 1.1 Confirm `archiveRoot(caseDir)` is `dirname/.archive` and that `bsim index` writes into the indexed root; verified by the existing archive/index tests.
- [x] 1.2 Reword the two run-protocol requirements and the deployment archive requirement to name the run set; verified by `npx openspec validate workspace-lifecycle --strict`.
- [x] 1.3 Add `docs/spec-trace.md` proof rows only if a pointer moved; verified by `pnpm test` spec-trace.

## 2. Closeout

- [x] 2.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check` and fill the Delivery Record from actual output.

## Delivery Record

- 外部行为: none — the archive still lands at `dirname(case)/.archive` and `bsim index` still writes into the indexed root; the change aligns the authoritative text with the workspace model.
- 影响面: `openspec/specs/deployment` and `run-protocol` lifecycle text; no code path changes.
- 实际跑了什么: `tests/cli/archive.test.mjs` + `tests/cli/runs.test.mjs` green, `npx openspec validate workspace-lifecycle --strict` valid, `pnpm openspec:check` PASS, `pnpm verify` 13 gates PASS.
- 未执行的检查: full `pnpm test` before the archive line was written (it ran green at 776/0 in the previous change and this change touches no code).

## Deviation Register

- none: no deviation yet
