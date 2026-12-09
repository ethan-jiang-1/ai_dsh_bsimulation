# Proposal: evidence-doc-open-failure-visibility

## Why

在「决策评审」右栏「简报」底部，`完整决策简报 / 证据依据 / 情景测算 / 综合评估 / 专家评审录`
五个入口失败时不告诉用户原因：右栏会话面未挂载时点击静默无反应，宿主不可达时打开的文档
只剩一行 `Failed to fetch`；同时简报顶部把**内容门禁**错误（`human/FEEDBACK.md` G12）说成
「部分文件读取失败」，让用户以为案件文件丢了。根因见 `BUG-711`：`openDocument` 的
`false` 返回值被丢弃，且 `degraded` 用整个 `projection.errors` 判定。

## 可观察断言

- 入口: 真实 dev GUI（`bash tools/dev/gui.sh --json`）→ 任一案件会话 → 右栏「简报」。
- 看到: 只有真实读取失败才出现「部分文件读取失败」；纯内容门禁改为
  「有内容门禁错误（human/FEEDBACK.md），显示的是降级视图」；点击打不开的文档在按钮下方出现可见拒绝文案。
- 反例: 把 `degraded` 改回 `projErrors.length > 0`，或删掉 `EvidenceFooter` 的
  `failedKey` 分支，`tests/contracts/cockpit-ui-failure.spec.ts` 的用例必红。

## What Changes

- 投影新增 `readErrors: string[]`（`errors` 保持"全部错误"的旧语义，向后兼容）。
- 客户端 `degraded` 只认读取失败；新增 `errors.gate`，简报与决策台用新文案点名门禁文件。
- `EvidenceFooter` / `FinalLink` 在 `openDocument` 拒绝或抛错时给出可见拒绝，且 FINAL 不再
  退化为裸 `/bizsim/final?...` 新标签页。
- 明确不做：不改文档查看器本身（DSH 侧）、不改 `/bizsim/final` 路由、不改 `process.steps`
  的 `ran` 语义。

## Capabilities

### Modified Capabilities

- `cockpit/projection`: 读取失败与内容门禁错误分成两个列表，`errors` 仍是并集。
- `cockpit/ui`: 证据/交付链接的失败态可见；简报横幅按错误类别说话。

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/projection.ts`、
  `packages/bizsim-pack/src/client/contract/{view-model,primitives,types}.tsx`、
  `packages/bizsim-pack/src/client/decision/{brief,decision-studio}.tsx`、
  `packages/bizsim-pack/src/shared/contracts.ts`、dictionaries zh/en。
- Compatibility: 投影字段为**新增**；`errors` 语义不变；客户端在缺 `readErrors` 的旧宿主上
  退化为"没有读取失败证据"（门禁文案），不会误报读取失败。
- Acceptance: `tests/contracts/cockpit-ui-failure.spec.ts` + 既有 cockpit 契约套件。

## Decomposition

- source_issue: `BUG-711-evidence-doc-open-silent-failure`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: direct: 单个缺陷的三个面（投影分类、视图判定、链接失败态）共享同一条契约。
- not_split_because: 拆开会出现"横幅改了但点击仍静默"的半修状态。
- landing_order: 投影 → 视图 → 链接失败态。

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/view-model.ts`
- seam: protocol
- bounded question: 失败能否只按真实类别说话，并在点击处可见？
- adjacent contracts: `cockpit/projection` 的 `errors` 语义；`FinalLink` 的兜底路由。
- evidence seam: `tests/contracts/cockpit-ui-failure.spec.ts`（无浏览器、真实客户端运行时）。
- not in scope: DSH 文档查看器的读取错误渲染；`/bizsim/final` 路由行为。
- triggered policies: 无（`openspec/triggers.md` 无对应触发项）。

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `cockpit/ui` + `cockpit/projection`
- discovery entry: `openspec/CAPABILITIES.md` 的两个 cockpit capability
- earliest capture layer: 客户端运行时契约测试（无浏览器）
