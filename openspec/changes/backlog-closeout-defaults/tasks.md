# Tasks

## 1. OpenSpec seed guard

- [x] 1.1 Red tests first in `tests/checks/backlog/backlog-move.test.ts` and `tests/checks/gates/openspec-flow.test.ts`: a `待落地` issue missing `## OpenSpec 落点`, missing one of its six fields, or using a placeholder is rejected; a filled seed passes.
- [x] 1.2 Add the shared `openSpecSeedErrors` reader in `tools/backlog/card.ts`; call it from `guardReadyIssue` (`tools/backlog/move.ts`) and `checkCardShape` (`checks/gates/openspec.ts`).
- [x] 1.3 Add `## OpenSpec 落点` to `tools/backlog/templates/issue.md`; record the same ready requirement in `_backlog/issues/README.md` and `openspec/methods/issues-to-openspec.md`.

## 2. Workflow defaults

- [x] 2.1 Add the always-loaded Work defaults block to `AGENTS.md`: research first, issue OpenSpec seed, contract-family bug grouping, one active change at a time, atomic closeout + research archive, "收口 = sweep", no routine approval stops.
- [x] 2.2 Tighten the owner docs: `_backlog/AGENTS.md`, `_backlog/research/README.md`, `openspec/AGENTS.md`, `openspec/methods/bug-fix.md`, `docs/engineering/dev-loop.md`.
- [x] 2.3 Add the sequential active-change rule to `openspec/AGENTS.md` / `issues-to-openspec.md`; warn in `tools/openspec/new-change.ts` when another active change exists; test the warning in `tests/checks/openspec/new-change.test.ts`.
- [x] 2.4 Add the doc contract assertion in `tests/contracts/doc-contract.spec.ts` so the default phrases and seed requirement cannot silently disappear.

## 3. Verify and close

- [x] 3.1 Run the targeted guard/new-change/doc tests and `pnpm openspec:check`.
- [x] 3.2 Run `pnpm verify:fast` and any affected gate suite; record actual receipts.
- [ ] 3.3 Fill the Delivery Record, run the independent review for the guarded `checks/gates/openspec.ts` change, then closeout archive this change and its issue.

## Delivery Record

- 外部行为: 未改产品行为。`待落地` issue 缺 `## OpenSpec 落点` 或占位字段会被 `backlog:move` 与 `checkCardShape` 拒绝；`openspec:new` 在另有 active change 时给出非阻塞 warning；常驻说明写明 research-first、同族 bug 合组、一次一个 active change、跟手归档与 `收口` sweep。
- 影响面:`_backlog/AGENTS.md`, `_backlog/issues/2026-12-25-backlog-closeout-defaults.md`, `_backlog/issues/README.md`, `_backlog/research/README.md`, `AGENTS.md`, `checks/gates/openspec.ts`, `docs/engineering/dev-loop.md`, `openspec/AGENTS.md`, `openspec/methods/bug-fix.md`, `openspec/methods/issues-to-openspec.md`, `tests/checks/backlog/backlog-move.test.ts`, `tests/checks/gates/openspec-flow.test.ts`, `tests/checks/openspec/new-change.test.ts`, `tests/checks/openspec/rejected-workflow.test.ts`, `tests/contracts/doc-contract.spec.ts`, `tools/backlog/card.ts`, `tools/backlog/move.ts`, `tools/backlog/templates/issue.md`, `tools/openspec/new-change.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / guard false negative / doc drift
- 选层理由: targeted in-process policy tests are the lowest seam that sees the seed guard and the new-change warning; no product runtime path is touched.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/backlog/backlog-move.test.ts tests/checks/gates/openspec-flow.test.ts tests/checks/openspec/new-change.test.ts tests/checks/analyze/surface-audit.test.ts tests/contracts/doc-contract.spec.ts` (5 files, 126 passed); `pnpm verify:fast` PASS; `pnpm openspec:check` PASS.
- 证据坐标: `tests/checks/backlog/backlog-move.test.ts` · `tests/checks/gates/openspec-flow.test.ts` · `tests/checks/openspec/new-change.test.ts` · `tests/contracts/doc-contract.spec.ts` · `tools/backlog/card.ts` · `tools/openspec/new-change.ts`
- 先红检查: temporarily removing the `openSpecSeedErrors` calls from `tools/backlog/move.ts` and `checks/gates/openspec.ts` made the two seed tests fail (2 failed, 83 skipped); restoring them made both pass.
- 未执行的检查: `pnpm test` (full all-lane matrix) and full `pnpm verify` (pack-artifact/pack-install) — not required for this repo-doc/tooling change; targeted checks and `verify:fast` are the routed evidence. The earlier full `pnpm test:checks` run exposed one pre-existing HEAD failure in `rejected-workflow.test.ts` (`删除项` placeholder) plus environment/timeout failures not on the changed paths.
- 删除项: removed duplicated four-quadrant and runtime-directory prose from root `AGENTS.md` (owner docs retain it) and replaced the issue template's missing-seed path; the always-loaded block is a pointer-level summary, not a second ledger.
- 归属文件: `_backlog/AGENTS.md`, `_backlog/issues/2026-12-25-backlog-closeout-defaults.md`, `_backlog/issues/README.md`, `_backlog/research/README.md`, `AGENTS.md`, `checks/gates/openspec.ts`, `docs/engineering/dev-loop.md`, `openspec/AGENTS.md`, `openspec/methods/bug-fix.md`, `openspec/methods/issues-to-openspec.md`, `tests/checks/backlog/backlog-move.test.ts`, `tests/checks/gates/openspec-flow.test.ts`, `tests/checks/openspec/new-change.test.ts`, `tests/checks/openspec/rejected-workflow.test.ts`, `tests/contracts/doc-contract.spec.ts`, `tools/backlog/card.ts`, `tools/backlog/move.ts`, `tools/backlog/templates/issue.md`, `tools/openspec/new-change.ts`

## Deviation Register

- none: delivered as designed; no deviation.
