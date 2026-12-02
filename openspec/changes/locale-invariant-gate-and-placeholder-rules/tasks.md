# Tasks: locale-invariant-gate-and-placeholder-rules

## 1. RED Regressions & Implementation

- [x] 1.1 Create `tests/lib/gates/bilingual-gates.spec.mjs` with 7 F4 bilingual metamorphic tests (`BUG-341`, `BUG-342`, `BUG-417`, `BUG-418`, `BUG-419`, `BUG-420`, `BUG-424`) and observe 7/7 RED before implementation.
- [x] 1.2 Add full-width colon support to `LABELED_LINE` and export single-owner `isPlaceholderText` in `packages/bizsim-pack/src/lib/document.mjs`.
- [x] 1.3 Wire `isPlaceholderText` into `gates/frame.mjs`, `posture.mjs`, `brief-core.mjs`, `gates/plan.mjs`, `gates/panel.mjs`, and `gates/final.mjs`; anchor `pending`/`as needed` and add bilingual `unknown`/`未知` + full-width colon checks in `gates/plan.mjs`.
- [x] 1.4 Implement bilingual unanimous/split/false-unanimity and multi-line `reportContent` in `gates/panel.mjs`, CJK/backtick delimiter parsing in `gates/sources.mjs`, Chinese non-pass `## Next` tokens in `gates/pev.mjs`, and Unicode `EVIDENCE_FILE` + unfenced `TBD`/`TODO` scanning in `gates/final.mjs`.

## 2. Sighting & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json` and verify 173/173 GREEN across `bilingual-gates.spec.mjs` and all 10 related gate/grammar/posture suites + `pnpm verify:fast`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 7 cards, move to `已落修`, verify 7/7 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: 所有受影响门禁（`frame`、`sources`、`panel`、`plan`、`pev`、`final`、`brief`）实现中英双语等价与全角/中文标点一致：`panel` 全票一致与分歧均支持中英双语并拒绝英文虚假一致及保留多行 `Consensus`；`frame`/`posture`/`panel`/`plan`/`brief`/`final` 统一通过 `document.mjs::isPlaceholderText` 识别 `待定`/`TBD.` 且不再误杀含 `pending`/`as needed` 的具体英文业务句；`sources` 接受中文顿号/全角标点与反引号；`pev` 非通过 `## Next` 接受中文处置动作；`final` 校验 CJK 证据文件名且忽略 fenced 代码块中的 `TBD`/`TODO`。
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/posture.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `tests/lib/gates/bilingual-gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: gate / bilingual, CJK punctuation, fence, and placeholder invariance (F4)
- 选层理由: `tests/lib/gates/bilingual-gates.spec.mjs` 作为 F4 双语蜕变 Oracle 直接驱动 `runGate` 与 `validateBrief` 公共门禁入口（7 个独立用例 < 1s），并回归验证 10 套既有门禁/语法/posture 套件（173/173）。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (229 suites); `node --test tests/lib/gates/bilingual-gates.spec.mjs tests/lib/gates/gates.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/sources.spec.mjs tests/lib/gates/frame-binding.spec.mjs tests/lib/gates/brief.e2e.mjs tests/lib/gates/candidate-plan.e2e.mjs tests/lib/gates/pev-contract.e2e.mjs tests/lib/gates/grammar-combinatorial.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs tests/lib/run/posture.spec.mjs` (173/173 pass); `pnpm verify:fast` (21/21 PASS); `pnpm backlog:prove-red` 7/7 RED -> GREEN
- 证据坐标: `tests/lib/gates/bilingual-gates.spec.mjs`（7 tests covering `BUG-341`, `BUG-342`, `BUG-417`, `BUG-418`, `BUG-419`, `BUG-420`, `BUG-424`）
- 先红检查: 7/7 FAIL before implementation (`zh unanimous conditional`, `Objective="TBD."`, `placeholder value "Pending Q3..."`, `source_ref "SRC-1、SRC-2"`, `English false unanimity "no split"`, `DISPOSITION.md Next "修复..."`, `missing CJK work/不存在.md`)
- 未执行的检查: Cluster C5 full `pnpm test:spec` (run after C5a/C5b/C5c close)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh`, pinned module surfaces, or undecided calc/currency contracts.
