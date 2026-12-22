---
status: 修就绪
opened: 2026-12-22
severity: P1
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
---

# BUG-945: 专家组一致赞成或反对的常见英文结论被误报为共识冲突

## 症状

同一组三个独立的合法 verdict（全 `support`）配认真填写的四节委任报告，Dissent 为 `none`、Consensus 是常见、没有假一致性的 `The panel unanimously approves.`，`runGate(dir,'panel')` 返回 `ok:false` 和 `does not agree with the verdicts (all support)`。全 `oppose` 配 `The panel advises against the plan.` 或 `All three seats recommend rejection of the plan.` 也被报错；合法中文 `三席都不建议推进。`同样被误杀。换以规范关键词 `All three seats support the plan.`／`All three seats oppose moving forward.`，就恢复通过。反驳的是合法一致报告的措辞，不是机械允许不真实的赞同声明。

违反 [chair preserves dissent 合同：反对/支持可由合法英文或中文报告，错误拒绝的是虚假一致或隐藏分歧](../../openspec/specs/artifacts/expert-panel/spec.md#L27-L34)。常见的委任一致结论无法通过冻结面板门禁，使真实流程无法 `advance`；不直接声称模型已经跑过这些报告。

## 根因

`panel.ts` 的 `matchesUnanimousVerdict` / `UNANIMOUS_AGREEMENT` 用较窄的肯定词表判断一致同意（`support`、`agree` 等）与一致反对（`oppose`、`reject` 等），无肯定匹配时误判为不一致；对真实否决推荐的 `advises against`、`recommend rejection`、`do not recommend proceeding`、`不建议推进` 也不视为与 `oppose` 一致。`the panel unanimously approves` 里虽含 `unanimously`，也缺少识别 `approve(s)`、`endorse`、`recommend proceeding` 的另一侧。新增词应只识别语义，不可随便把短语里出现的 `not` 当作否定：对照组 `No seat supports proceeding` 是否应通过需修时重新裁定，本卡证实用的是上述正向口径。

边界：规范已支持的原句和真实混合意见报告通过；不能为修假拒而让错误声称全体赞成但存在反对 seats、或空 Dissent 的混合 verdict 通过。`BUG-882` 是 RUN.md 标题结构，不是此词法语义。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。实际初始化三个 `stress_test` 临时案例，完整写出非空 RUBRIC、正确 Run/Basis/Scenario 的 brief、三个 distinct lens 的合法 verdict JSON 和四节充实的 PANEL.md。改变组内文案、保留同一结构化露出，调用导出 `runGate(dir,'panel')`：

```sh
node_modules/.bin/tsx runtime/tmp/round4-hunt/grammar-gates/panel-probe.ts
```

Lead 实跑回放留于 `runtime/tmp/round4-hunt/grammar-gates/panel-lead-replay.txt`，退出 0 是探针正常打印，不是 gate 通过。可查关键输出，JSON 中 `ok` 才是判定：

```text
{"label":"support: unanimously approves","ok":false,"errors":["PANEL consensus \"the panel unanimously approves.\" does not agree with the verdicts (all support)"]}
{"label":"oppose: advises against","ok":false,"errors":["PANEL consensus \"the panel advises against the plan.\" does not agree with the verdicts (all oppose)"]}
{"label":"oppose: baseline","ok":true,"errors":[]}
{"label":"zh oppose 不建议","ok":false,"errors":["PANEL consensus \"三席都不建议推进。\" does not agree with the verdicts (all oppose)"]}
```

探针中出现的少数支持对照表明不是缺失整个 PANEL 或环境导入失败。`runtime/tmp/round4-hunt/grammar-gates/panel-probe.ts` 包含正控、假一致负控和英文/中文变体；并非使用模型评委。

## 本该红的检查

**缺失检查面：断言**。当前 chair 一致性与分歧测试覆盖 canonical words（例如直接说 unanimously supports / all seats oppose），没有用相同合法 verdict 下的常见同义句、反对建议句或中文“都不建议”。修后要两侧分类各留有控制语料；不能用泛化匹配掩盖明确矛盾的假 unanimity。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归：后补真实的 `runGate('panel')` 正常支持／反对措辞通过与混合意见隐藏分歧失败的成组断言，保留真实四个分区、合法 lens 的边界。
- 语言处理与用户可见结论一致，不将措辞补丁扩成不可审阅的自然语言投机器；若需统一语义规则，修复者评估方向后落地。

## 红绿证据

未修，没有 red-green 或反向补丁；报告为调查中。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts` 的 `UNANIMOUS_AGREEMENT` / `matchesUnanimousVerdict`、同域的 `isSplitConsensus` 测试边界。
- 必要时审阅双语 templates/说明对允许措辞的公开约定，避免只满足某一语言。
