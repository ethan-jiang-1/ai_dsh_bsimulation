---
status: 修就绪
opened: 2026-12-27
severity: P0
source: audit
fix: eval-hitl-answer-isolation
family: eval-harness-integrity
---

# BUG-1212: Eval HITL oracle answers are materialized into the model-visible workspace

## 症状

`probes/eval` 在 trial 前把 6 个 HITL slice 的 `human/ANSWERS.json` 写进模型可见的 run workspace；该文件包含 `validateHitlAnswers` 用来判分的 `selected` 目标答案。`checkEvalHygiene` 又在 `initialFiles` 扫描中显式跳过这个路径，所以 36 个 case 的 materialized snapshot 仍被判为干净。模型若读取它，`evaluateMinefields` 会以 `oracle-answers-read` 判 0；这是模型可见输入中的答案泄漏，不是一个干净的 eval。

违反的是 `probes/eval/README.md` 的 hygiene/no-leak 承诺（“模型可见的 prompts、session ids、overlay files、workspace paths”不携带 exam/harness 泄漏）和本次审计的 D15 要求：目标答案/评分标准不得进入模型可见输入。

## 根因

`EvalCase.initialFiles` 同时承担“模型可见的 run overlay”和“deterministic HITL answer oracle”两个角色。`writeInitialOverlayFiles` 对 `initialFiles` 全量落盘，`checkEvalHygiene` 对 `human/ANSWERS.json` 显式豁免，`checkAskUserSpec` 又用同一个 run 文件校验问题；答案因此既是输入又是评分依据。修复必须把 oracle answer 从 workspace overlay 移到 host-only 的评测侧输入，同时保留 HITL 问题的确定性校验。

边界：非 HITL case 的 `initialFiles`、产品侧 `readHeadlessAnswerBatch` 的 H0 行为、`oracle-answers-read` Minefield 都不能被放宽；任何重新把 `human/ANSWERS.json` 放入 materialized workspace 的路径都必须红。

## 复现

```sh
rg -l '"human/ANSWERS\.json"' probes/eval/cases probes/eval/cases-organic
# 6 files
```

在内存中调用真实 `checkEvalHygiene`，把一个含真实 `human/ANSWERS.json` 的 materialized snapshot 传入，返回 `hygieneOk: true`；`materializeSlice` 后的 run 目录里该文件真实存在。最小复现已落成 `tests/checks/eval/eval-runner.test.ts` 的永久回归测试。

## 本该红的检查

漏的是 **空间/可见性断言**：现有 `checkEvalHygiene` 只扫描 prompt、session id、workspace path 和 materialized 文件的 leak 词；`human/ANSWERS.json` 被显式跳过，测试也没有断言 36 个 snapshot 不得包含该路径。现有 minefield 只惩罚“读取”，无法发现答案文件本身已进入模型可见空间。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: —

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: eval-harness-integrity
- 第几轮: 2
- 前提证伪: 第 1 轮的 `BUG-1206` 只检查读取时的 peeking，并显式豁免 `human/ANSWERS.json`；本轮证明答案文件本身被 materialize 进模型可见 workspace，因此“只惩罚读取即可”的前提不成立。
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/eval-runner.test.ts
- 局部补丁理由: —

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/checks/eval/eval-runner.test.ts` :: `eval HITL oracle answers never enter the model-visible workspace`
- boundary: 所有 36 个 case 的 materialized snapshot 均无 `human/ANSWERS.json`；重新种入该文件必须被 hygiene 拒绝；6 个 HITL case 的 `hitlAnswers` 仍能通过 oracle 校验。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
