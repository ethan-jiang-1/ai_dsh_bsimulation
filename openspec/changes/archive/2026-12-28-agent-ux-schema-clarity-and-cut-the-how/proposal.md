# Proposal: agent-ux-schema-clarity-and-cut-the-how

## Why

Wave 1's clean live `organic` `repeat=3` baseline (`4/21 = 19.05%`, `evalSetSha=1d28762607294ac2b6dd4d34695dc478657a9b8c442c8bb7d31356edc64ae998`, 41m48s) isolated the exact Disease-B product/prompt/tool-UX bottlenecks across all 21 transcripts:
1. Unconditional `CURRENT.md` routing hijacked plain-English BP summaries into full H0 intake (11–26 tool calls, 182–188s).
2. `basis/SKILL.md` omitted the `basis/basis.json` JSON schema and exact command order, causing 22–54 calls hunting pack `src/` / `scripts/` (183–185s).
3. `intake/SKILL.md` did not warn against calling `bsim check --gate frame` before H0 confirmation.
4. `simulate/SKILL.md` did not specify the direct `read` + `bsim panel tally --write` path when `panel/verdicts/*.json` already exist.
5. `validator` attempted `read` on `EXECUTE.md` (and guessed `iter-0`) 3/3 times despite persona prose.
6. `calc.ts#computeMetric` threw bare `unknown formula_ref: <id>` without listing valid registered IDs.

## 可观察断言

- 入口: Lead preset（`packages/bizsim-pack/presets/lead/preset.patch.yml`）、`basis`/`intake`/`simulate` skills、Validator preset/`pev-validate` skill、`computeMetric`（`packages/bizsim-pack/src/lib/calc.ts`）
- 看到: `patchBytes` 仍在字节上限内（`lead <= 6200`）；纯概念问答零工具直答，轻摘要不触发 `intake`/`create_goal`/H0 卡；`basis/SKILL.md` 内含最小 `basis.json` schema 与精确三步顺序；`intake` 不在 H0 前跑 `check --gate frame`；`simulate` 对既有 verdicts 直接 `panel tally --write`；`validator` 禁止对 `EXECUTE.md` 发起存在性读取且标注 `iter-1`；`computeMetric` 未知公式报错列出合法 ID；同 `evalSetSha` 真模型 `organic` `repeat=3` `--compare` 验证净收益。
- 反例: 若 `lead` 越过 `6200 B`，`pnpm surface:record` / `presets.spec.ts` 变红；若删掉 `create_goal` 实质立项短语，`carrier-consistency.spec.ts` 变红；若 `calc.ts` 未知公式漏列 `calc.runway.v1`，`calc.spec.ts` 变红。

## What Changes

- Tighten Lead routing in `presets/lead/preset.patch.yml` (and sync `snapshots/session/lead-short/system-prompt.expected.md` + surface snapshot) to short-circuit pure Q&A and light BP summaries and prohibit reading `node_modules/dsh-bizsim-pack/{src,scripts}/` or parent directories.
- Rewrite `presets/lead/skills/basis/SKILL.md` with the exact minimal `basis/basis.json` schema, 3-step command order, and `FC-*`/`DP-*` `frame_ref` rule (cutting redundant prose).
- Add pre-H0 `check --gate frame` warning in `presets/lead/skills/intake/SKILL.md`.
- Add existing-verdicts direct `read` + `./bin/bsim panel tally <run> --write` path in `presets/lead/skills/simulate/SKILL.md` Step 5.
- Clarify zero-touch `EXECUTE.md` / `panel/verdicts/*` and `iter-1` starting lane in `presets/validator/preset.patch.yml` and `presets/validator/skills/pev-validate/SKILL.md`.
- Append valid formula IDs to `unknown formula_ref:` in `packages/bizsim-pack/src/lib/calc.ts` and assert in `tests/lib/method/calc.spec.ts`.
- 明确不做：不修改 `probes/eval/cases-organic/*`、`fixtures.ts`、`oracle.ts` 或 `cases/`（确保 `evalSetSha` 与 Wave 1 逐字节一致以便严格 `--compare`）；不修改 `vendor/dsh/`；不新增第 33 个 gate。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: clarify plain-Q&A/summary routing, `basis.json` schema & command ordering, pre-H0 gate timing, existing-verdict panel tallying, and validator zero-touch `EXECUTE.md` / `iter-1` instructions while staying within resident byte budgets.

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/{basis,intake,simulate}/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/src/lib/calc.ts`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/`, `tests/lib/method/calc.spec.ts`.
- Compatibility: `R-015`, `R-017`, `R-054`, `R-062` intact; `evalSetSha` unchanged (`1d2876260729...`).
- Acceptance: AC1–AC4 in `_backlog/issues/2026-12-28-agent-ux-schema-clarity-and-cut-the-how.md`.

## Decomposition

- source_issue: `2026-12-28-agent-ux-schema-clarity-and-cut-the-how`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All Disease-B prompt/skill/calc-hint fixes target the same model-visible plane and must land together for one clean apples-to-apples live `--compare` against Wave 1.
- not_split_because: Splitting would double live eval runs and obscure net delta.
- landing_order: Wave 1 (archived) -> Wave 2 (this change) -> Wave 3 -> Wave 4

## Change Focus

- primary owner: `packages/bizsim-pack/presets/` + `packages/bizsim-pack/src/lib/calc.ts`
- seam: skill
- bounded question: Do transcript-calibrated routing, schema clarity, and actionable formula errors raise live `organic` `repeat=3` pass rate and cut thrashing while staying within resident byte ceilings?
- adjacent contracts: `R-014`, `R-015`, `R-017`, `R-054`, `R-062`
- evidence seam: `presets.spec.ts`, `carrier-consistency.spec.ts`, `surface.spec.ts`, `calc.spec.ts`, `tests/evidence/`, live 7-way parallel `organic` `repeat=3` `--compare`
- not in scope: `vendor/dsh/`, `probes/eval/cases-organic/*`, `fixtures.ts`, `oracle.ts`, `cases/`, `shell.ts`, `egress.ts`
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/agent/orchestration/spec.md`
- discovery entry: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- earliest capture layer: `tests/contracts/presets.spec.ts` and `tests/contracts/carrier-consistency.spec.ts`
