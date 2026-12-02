# Tasks: brief-pack-and-structure-gate-integrity

## 1. RED Regressions & Implementation

- [x] 1.1 Add 3 RED regression tests in `tests/lib/delivery/pack.e2e.mjs` (`BUG-415`), `tests/lib/gates/brief.e2e.mjs` (`BUG-416`), and `tests/lib/gates/artifact-gates.spec.mjs` (`BUG-423`) and observe 3/3 RED before implementation.
- [x] 1.2 Fix shadowed `text` locals, `provenance.brief_digest` footer lookup, integer `ask.recommended` resolution, and `candidates/<id>/pev/c` appendix scanning in `packages/bizsim-pack/src/lib/pack.mjs`.
- [x] 1.3 Accept finite numeric `change[].threshold` (including `0`) and bounds-check integer `ask.recommended` in `packages/bizsim-pack/src/lib/brief-core.mjs` and `packages/bizsim-pack/src/lib/brief-render.mjs`.
- [x] 1.4 Check `PLAN.md` and `pev/c` for every confirmed comparison-set candidate in `packages/bizsim-pack/src/lib/gates/structure.mjs`.

## 2. Sighting & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json` and verify 121/121 GREEN across `pack.e2e.mjs`, `brief.e2e.mjs`, `artifact-gates.spec.mjs`, `comparison-round.e2e.mjs`, and `comparison-set.e2e.mjs` + `pnpm verify:fast`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-415`, `BUG-416`, `BUG-423`, move all 3 to `已落修`, verify 3/3 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: `bsim pack` 正常渲染全部 panel verdict（修复局部 `text` 遮蔽）、优先输出 `provenance.brief_digest` 指纹、将合法整数索引 `ask.recommended`（含 `0`）解析为对应选项标签并输出全部 `candidates/<id>/pev/c` 验证结果；`brief-core` 与 `brief-render` 接受并保真渲染数值型 `threshold`（含 `0`，不再误写为 `not computed`）且拦截越界整数 `ask.recommended`；`structure` 门禁在多候选比较集（`active_candidate = null`）下按 `comparisonSet(runDir)` 校验每个候选的 `PLAN.md` 与 `pev/c`。
- 影响面: `packages/bizsim-pack/src/lib/pack.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `tests/lib/delivery/pack.e2e.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: gate / brief, pack, and multi-candidate structure fidelity (F4)
- 选层理由: `pack.e2e.mjs`、`brief.e2e.mjs` 与 `artifact-gates.spec.mjs` 直接验证 `renderDecisionPack`、`validateBrief`/`renderBriefText` 与 `runGate(runDir, 'structure')`，并回归多候选 `comparison-round`/`comparison-set`（121/121）。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (229 suites); `node --test tests/lib/delivery/pack.e2e.mjs tests/lib/gates/brief.e2e.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/comparison-round.e2e.mjs tests/lib/run/comparison-set.e2e.mjs` (121/121 pass); `pnpm verify:fast` (21/21 PASS); `pnpm backlog:prove-red` 3/3 RED -> GREEN
- 证据坐标: `tests/lib/delivery/pack.e2e.mjs` (`BUG-415`); `tests/lib/gates/brief.e2e.mjs` (`BUG-416`); `tests/lib/gates/artifact-gates.spec.mjs` (`BUG-423`)
- 先红检查: 3/3 FAIL before implementation (`- finance.json：未提供`, `change[0].threshold: ... needs a threshold`, `pack Validation appendix must include C1 PEV-C`)
- 未执行的检查: Cluster C5 full `pnpm test:spec` (run right after C5c archives)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh`, pinned module surfaces, or legacy pre-v11 compass checks (`BUG-364`).
