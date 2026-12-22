---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-projection-truth
---

# BUG-1048: `cases.ts` silently hides corrupt `assessment/DECISION.json` and `process.ts` masks corrupt `panel/verdicts/*.json` as `reviewedNone`

## 症状

1. 在 `readCases()` / `POST /bizsim/cases` 中，当某 case 的 `assessment/DECISION.json` 存在但内容是损坏 JSON 时，返回行仍为 `ready: "not_ready", recommendation: null, error: null`——该 case 不会被归入 Cases 中心的 `Unreadable` 分组，也无任何错误提示。
2. 在 `buildProcessDetail()` 中，当 `panel/verdicts/finance.json` 存在但内容是损坏 JSON 时，尽管 `errors[]` 记录了解析错误，但 `reviewed` 阶段的摘要仍返回 `{ key: 'reviewedNone' }`（“评审未跑”）。

违反 `openspec/specs/cockpit/ui/spec.md`（Cases hub 须忠实归因不可读 case 文件）与 `openspec/specs/cockpit/projection/spec.md`（过程投影不得把不可读评审伪装成未跑）。

## 根因

1. `briefMetaOf`（`packages/bizsim-pack/src/cockpit/cases.ts`）捕获 `GrammarError` / `SyntaxError` / `EACCES` 后直接返回 `{ ready: null, recommendation: null }`，没有错误回传通道，`readCase` 也未检查 `briefStatus` 的 `readErrors` / `corrupt` 状态。
2. `summaryOf`（`packages/bizsim-pack/src/cockpit/process.ts`）的 `reviewed` 分支仅判断 `!context.verdicts.length`，未考虑 `panel/verdicts/` 中存在解析/读取失败文件的情况。

Boundary: 缺失 `assessment/DECISION.json`（尚未生成）的正常进行中 case 仍须 `error: null`；真正没有任何 `panel/verdicts/*.json` 文件的 case 仍须返回 `reviewedNone`。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 初始化 case，写入 `"{broken json"` 到 `assessment/DECISION.json`，调用 `readCases([ws])`。
2. 初始化 case，创建 `panel/verdicts/finance.json` 并写入 `"{bad json"`，调用 `buildProcessDetail(runDir, readState(runDir))`。

**Observed**:
- (1) `readCases`：`ready: "not_ready", recommendation: null, error: null`
- (2) `buildProcessDetail`：`verdicts: []`, `reviewedSummary: { key: 'reviewedNone' }`, `errors: ["panel/verdicts/finance.json: Expected property name or '}' in JSON at position 1 (line 1 column 2)"]`

**Expected**:
- (1) `CaseRunRow.error` 明确记录 `assessment/DECISION.json` 不可读，使其进入 `Unreadable` 分组。
- (2) 当存在损坏/不可读 verdict 文件且无有效 verdict 时，`reviewed` 摘要应标明不可读状态而非 `reviewedNone`（“评审未跑”）。

## 本该红的检查

**缺失检查面：文件种类覆盖**。Cases hub 不可读回归仅损坏了 `state.json` 和 `decisions/DECISIONS.md`；`process` 评审测试未覆盖全部 verdict 文件损坏的摘要键。

## 修复编组

- 编组: cluster
- 同组: BUG-1037

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-cases.e2e.ts` :: `readCases surfaces corrupt DECISION.json and process distinguishes corrupt verdicts from reviewedNone`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.ts` (`briefMetaOf`, `readCase`)
- `packages/bizsim-pack/src/cockpit/process.ts` (`readVerdicts`, `summaryOf`)
- `openspec/specs/cockpit/ui/spec.md`
- `openspec/specs/cockpit/projection/spec.md`
