---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-panel-negation
---

# BUG-969: `panel.ts` unanimous `support`/`strong_support` accepts direct English and Chinese rejections

## 症状

在三席一致 `support` 或 `strong_support` 的专家评审中，`panel/PANEL.md` 的 `Consensus` 直接写出拒绝或否定结论（例如 `"The panel declines to approve the plan."`、`"The panel don’t approve the plan."`、`"三席都不同意该方案。"`、`"全票未通过。"`）时，`runGate(runDir, 'panel')` 仍返回 `ok: true`。Round 4 在 `BUG-945` 及后续多次补丁（`1910545a`、`36c222d3`、`31489c0c`、`e279763e`、`deb25ac5`）之后，仍存在大面积否定/反对绕过。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.ts` 中 `UNANIMOUS_AGREEMENT.support` 与 `UNANIMOUS_AGREEMENT.strong_support` 依赖脆弱的正则黑名单：
1. 缩写否定仅匹配 ASCII 单引号 `\x27`，未匹配弯引号 `’`（U+2019）。
2. 否定词与动词之间仅允许 `{0,3}`/`{0,4}` 个纯英文字母词，遇到逗号、副词插入语或并列连词即失效。
3. 缺少常见否定/拒批表达：`declines to`、`refuses to`、`fails to`、`unable to`、`neither`、`zero`、`conditionally`、`reject`/`veto`、`approve? no`、`endorse rejecting` 等。
4. 中文规则未复用 `oppose` 已有的 `ZH_CLAUSE_NEGATION` 分句否定逻辑，遗漏 `不同意`、`不赞成`、`不通过`、`未通过`、`未同意`、`未获通过`、`无人支持`、`没有.*支持` 等表达。

Boundary：正当的一致支持表述（如 `"The panel unanimously approves."`、`"No dissent and the panel approves."`）必须继续通过。

## 复现

创建三席全为 `support`（或 `strong_support`）的 `stress_test` case，`PANEL.md` 写入 `Consensus: <wording>`、`Dissent: none.`，执行 `runGate(runDir, 'panel')`：

- 对照（应通过）：`"The panel unanimously approves."` → `PASS`
- 以下全部**观察 `PASS`（`ok=true`）**，预期 `FAIL`：
  - `"The panel declines to approve the plan."`（`support` & `strong_support`）
  - `"The panel refuses to approve the plan."`（`support`）
  - `"The panel fails to approve the plan."`（`support`）
  - `"The panel is unable to approve the plan."`（`support`）
  - `"All seats reject the plan and refuse to approve it."`（`support`）
  - `"The panel don’t approve the plan."` / `"won’t"` / `"can’t"` / `"doesn’t"`（U+2019 `’`；`support` & `strong_support`）
  - `"Neither seat approves the plan."`（`support` & `strong_support`）
  - `"Zero panelists approve the plan."`（`support`）
  - `"The panel conditionally approves the plan."`（`support` & `strong_support`）
  - `"All three seats endorse rejecting the plan."`（`support`）
  - `"All seats approve. All seats reject the proposal."`（`support`）
  - `"All seats approve? No."`（`support`）
  - `"The panel does not, in fact, approve the plan."`（`support`）
  - `"The panel says it will not and cannot, ever, approve."`（`support`）
  - `"No panelist, even conditionally, approves the plan."`（`support`）
  - `"The panel approves nothing and vetoes the plan."`（`support`）
  - `"三席都不同意该方案。"`（`support`）
  - `"三席均不赞成推进。"`（`support` & `strong_support`）
  - `"全票未通过。"`（`support` & `strong_support`）
  - `"三席无人支持该方案。"`（`support`）
  - `"没有一位专家支持。"`（`support`）
  - `"三席未获通过。"`（`support`）
  - `"三席均未同意。"`（`support`）

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.ts` 的 `panel gate accepts ordinary unanimous approval and rejection wording` 用例仅枚举了少数 ASCII 否定句（`do not`/`cannot`/`can't`/`doesn't`/`No`/`Nobody`/`None`），未覆盖弯引号、插入语、语义拒批动词及中文 `不同意/不赞成/未通过/无人支持`。

## 修复编组

- 编组: cluster
- 共同契约: `panel.ts` 的 `UNANIMOUS_AGREEMENT` 必须基于统一的中英文肯定/否定与冲突语义判定，禁止仅靠零散 ASCII 短语黑名单判断一致决议是否与席位 verdict 冲突。
- 同组: `BUG-969`, `BUG-970`

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects negated and contradictory unanimous consensus prose`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts` (`UNANIMOUS_AGREEMENT`, `matchesUnanimousVerdict`, `ZH_CLAUSE_NEGATION`)
- `tests/lib/gates/artifact-gates.spec.ts`
