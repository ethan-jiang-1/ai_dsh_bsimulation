---
status: 已结
opened: 2026-12-31
type: Task
review: agent
reviewed: 2026-12-31
reviewer: subagent:spec-reviewer+standards-reviewer
review_note: Spec and Standards dual-axis review APPROVED after persisted-shape fix.
---

# Issue: Cockpit 展示与动作真值：量纲、门禁错误、干净简报链接和只读态提示

## 问题与期望结果

2026-12-31 的 E2E UI 走查（[研究题](../research/2026-12-31-post-ui-adjustment-e2e-audit/README.md)）在隔离 sandbox 的 GuidePage、Cases 与只读 Brief 中复现了几条同一族的“界面说法与底层事实不一致”：

1. **What-If 敏感度排行的单位来自输入变量，不是主指标**：良品率显示 `波动影响 130052000.0%`，月订单量显示 `1,483,600 unit/month`，而第 3 关同一数据是 `130.1 万 CNY`。`runCausalTornado` 把 `swing`（主指标差额）和输入节点 `node.unit` 绑在一起。
2. **复合单位被截断**：`CNY/month` 显示成 `万 CNY`，`CNY/(customer*month)` 显示成 `CNY`；第 1 关还是 `8000000 CNY` / `0.86 ratio` 的原始值，第 2 关是 `800.0 万 CNY` / `86.0%`。
3. **空括号错误**：`case-story-blocked` 显示 `有内容门禁错误（），显示的是降级视图`；无路径前缀的 gate error 被 `gateFileNames()` 抽成空串。
4. **“干净简报”链接漏 `format=clean`**：GuidePage 第 5 关的“打开一页纸干净简报”打开 raw FINAL，含 HTML comment、64-hex digest 和 `no_go`；同页“洁净版简报”用的是正确 URL。
5. **不可读案件的提示承诺了不存在的动作**：`case-malformed` 说“部分材料无法读取，但仍可打开查看其余只读内容”，但“打开”按钮 disabled，点卡片预览也只有 `assessment/DECISION.json: unreadable or invalid JSON`。
6. **旧案量纲校验错误直接透出英文 parser 文案**：`case-pev-live` 等 5 个 v11 旧案（`legacy:false`）显示 `部分工作台数据校验失败：... unit "EUR/seat/year" has multiple slash-separated qualifiers`。
7. **兼容/阻塞状态只报状态、不说下一步**：只读态有“版本需适配确认”却没有说明“接受动作只在继续对话后可做”；`case-story-blocked` / `case-pev-live` 提示“流程已阻塞 · 待处理”，但没有给出 `block_disposition` 的 CLI 恢复入口；同版本 `0.7.3 → 0.7.3` 的 behavior digest 漂移仍叫“包版本适配”。

期望：同一份数据在 Guide / Cases / Brief 中有一致的量纲、错误和链接说法；没有 GUI 动作时，界面明确说清可用路径，不再承诺不存在的动作；旧案的单位兼容和旧单位迁移另立范围，不在本卡偷偷改变语义。

## 当前情况

- 所有复现、截图路径和源码线索在 [研究活文档](../research/2026-12-31-post-ui-adjustment-e2e-audit/post-ui-adjustment-e2e-audit.md) 与 [阶段报告](../research/2026-12-31-post-ui-adjustment-e2e-audit/2026-12-31-e2e-audit-report.md)。
- 关键源码：`packages/bizsim-pack/src/shared/methods/what-if-causal.ts:1131`（tornado 的 `unit: node.unit`）；`packages/bizsim-pack/src/client/decision/what-if-causal-lab.tsx:284`；`packages/bizsim-pack/src/client/intake/guide-gates.tsx:370`；`packages/bizsim-pack/src/client/decision/dossier-sections.tsx:86`；`packages/bizsim-pack/src/client/cases/case-card.tsx:48`。
- 现有 `pnpm test:client:whole`（59 通过）与 `pnpm test:page` 没有覆盖这些路径；`pnpm probe:ui-sweep -- --live` 还会静默读到默认 dev GUI（本卡不修该工具，另记）。
- 本轮没有改产品源码；sandbox 的副作用（4 个 `case-audit-drift-*` 副本、两个 accept-pack、一个 session bind、locale 切换）在研究活文档里列明。

## 未决问题

- 无。旧单位 `EUR/seat/year` 的语义兼容/迁移不在本卡：本卡只把当前错误的可见表现改为“可理解说明 + 技术明细”，不改变 `unitVocabularyError` 的接受范围；另立 `legacy-unit-compatibility` 研究/issue。
- 只读态的“接受当前版本”不新增写入口，只补准确提示；真正的可编辑路径仍是“在新建对话中继续回答”。

## 下一步

1. 创建且只创建一个 change：`cockpit-display-action-truth`。
2. 先写红灯测试：GuidePage Gate 2 的百分比/单位、Gate 1 的数值格式、Gate 5 clean href、`gateFileNames` 无路径错误、`cases.unreadableArtifactHint`、同版本 compat 文案、blocked blocker 文案、readonly 提示。
3. 实现展示语义单源：共享 quantity formatter；UI 从所选 summary 节点派生 tornado 的 KPI unit（不改 `CausalTornadoRow`/持久化 computed 形状）；Guide/Cases/Brief 使用它；修 Guide clean link；增加门禁错误和 studio 错误的人类可读摘要（原始技术细节保留在 `<details>` 里）；只改兼容/阻塞提示，不新增写路径。
4. 构建并跑 `test:client:whole`、`test:page`、`verify:fast`、`verify:closeout`，做独立双轴审查，按 closeout 归档。

## 方案与取舍

- 已核对 `openspec/rejected/cockpit.md`：不新增文件写路径（R-037），不改 composer / 不建第二个模态（R-038），不把原始 gate dump 放进主流程（R-042 的“技术细节放 details”原则），不引入新的页面或平行状态源。`openspec/triggers.md` 无命中。
- **共享 quantity formatter**：`formatCausalQuantity(value, unit, lang, t)` 放 client contract（layer 0），Guide 与 What-If Lab 共用；保留复合单位（`CNY/month` 不截成 `CNY`，`ratio/month` 保留 `/month`），不改变数字计算。
- **tornado 单位**：`CausalTornadoRow.unit` 保持输入单位，持久化 computed 形状不变；UI 从 `tornado_config.summary_id` / 主 summary 节点派生 KPI unit 渲染 `swing`。这是语义 owner 修正，不靠改一个页面文案，也不破坏旧 run 的 JSON 对比。
- **门禁错误**：`gateErrorText(t, errors)` 在无文件路径时用新的 localized 无文件名文案；原始错误仍在 details/title 里可查。`studio` 校验错误同样改成摘要 + 原始明细。
- **只读/阻塞**：不假装有按钮；只读的兼容提示说明“在可编辑会话继续后接受”，blocked 的 blocker 文案说明 `block_disposition` 需经 CLI 记录。这样界面不再留无声死路，但不引入新的写入口。
- **旧单位**：不扩张本卡；`EUR/seat/year` 的接受/迁移另立 issue，避免在 UI 修复里悄悄改变计算语义。

## OpenSpec 落点

- capability: `cockpit/workspace-ui`, `cockpit/decision-ui`
- 入口: 真实 E2E GUI 的 GuidePage 1/2/5 关、`case-story-blocked` / `case-pev-live` 只读 Brief、Cases 的 `case-malformed` 卡片；`pnpm test:client:whole`、`pnpm test:page`
- 看到: Guide 敏感度行显示正确主指标单位且无巨大百分比；Guide 5 的 clean 链接带 `format=clean`；无路径 gate error 不再出现 `（）`；不可读案件不再承诺可打开；studio 校验失败先给本地化摘要、原始英文细节可展开；同版本 drift 和只读/阻塞状态给出下一步
- 反例: 把 UI 的 summary KPI unit 取回输入 `unit`、删掉 `format=clean`、让无文件名 gate error 再次渲染空括号、把 blocked/readonly 提示删回只有状态 → 对应契约断言红
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-client-surfaces.spec.ts`、`tests/lib/method/what-if-causal.spec.ts`（按实际落点增补），以及 `pnpm test:client:whole`、`pnpm test:page`、`pnpm verify:closeout`
- 明确不做: 不新增 GUI 写入口/决定路由；不修改旧单位解析与 `legacy` 判定；不修 `probe:ui-sweep --live` 的目标选择；不修 host 重启后的首屏 workspace 选择；不碰 vendor/dsh；不把未验证的旧单位迁移混入本卡

## 验收标准

- AC1: UI 从所选 summary 节点派生主指标 unit；GuidePage Gate 2 与 case studio 的敏感度 `swing` 用该单位；`CausalTornadoRow` / 持久化 computed 形状不变；`bp-hardtech-mfg` 不再出现 `130052000.0%`，Gate 3 仍显示 `130.1 万 CNY` 等主指标差额。
- AC2: 一个共享 quantity formatter 覆盖 Guide 1/2/3：`8000000 CNY`/`0.86 ratio` 显示为 `800.0 万 CNY`/`86.0%`，`CNY/month`、`CNY/(customer*month)`、`ratio/month` 的周期/分母不丢。
- AC3: 无路径前缀的 gate error 不再渲染 `有内容门禁错误（）`，而是 localized 的无文件名提示；有路径前缀时仍显示原文件列表。
- AC4: GuidePage Gate 5 的“打开一页纸干净简报”锚点 href 包含 `format=clean`；raw FINAL 与 clean one-pager 的既有契约不变。
- AC5: `cases.unreadableArtifactHint`（zh/en）不再承诺“仍可打开/其余只读内容”，与 disabled Open、预览只显示错误的现状一致；无新的 open 行为。
- AC6: `studio` 校验错误可见摘要为本地化文案，原始 parser 文本只在可展开技术明细中；`case-pev-live` 的 `EUR/seat/year` 文案不再作为主提示直接出现；不改变单位校验结果。
- AC7: 同版本 `compatible_drift` 使用“同版本、行为指纹需适配”文案；只读+可恢复时说明“继续到可编辑会话后再接受”；blocked blocker 文案说明 `block_disposition` 的 CLI 路径；不新增写入口。
- AC8: 新增/更新红灯测试先红后绿；`pnpm test:client:whole`、`pnpm test:page`、`pnpm verify:fast`、`pnpm verify:closeout` 通过（实际跑的与未跑的都记在 Delivery Record）；改动只影响上述 display/action truth，不触碰 vendor/dsh。

## Change map

- change_count: 1
- changes: cockpit-display-action-truth
- why_this_many: 这些发现共用同一个可观察契约——“界面必须对同一份数据说出真实、一致、可行动的状态”；单位/错误/链接/兼容/阻塞提示同属展示真值，拆开会让同一页面口径继续分叉
- not_split_because: 量纲 formatter、门禁错误展示、clean link、只读/阻塞提示都在同一批 Guide/Cases/Brief 渲染面上，用同一个 change 的回归面验证；没有独立的 capability/landing/approval 边界
- landing_order: 单 change 一次落地

## 落地关联

- change: `cockpit-display-action-truth` (archived 2026-12-31)
- AC1: `tests/contracts/dsh-whole-client-assembly.vitest.ts` — Gate 2 KPI-unit swing assertion
- AC2: `tests/contracts/cockpit-client.spec.ts` — `formatCausalQuantity` compound-unit test
- AC3: `tests/contracts/cockpit-client-surfaces.spec.ts` — `gateErrorText` pathless gate assertion
- AC4: `tests/contracts/cockpit-client.spec.ts` — Gate 5 clean link assertion
- AC5: `tests/contracts/cockpit-client-surfaces.spec.ts` — unreadable artifact hint assertion
- AC6: `tests/contracts/cockpit-client-surfaces.spec.ts` — `StudioErrorNotice` details assertion
- AC7: `tests/contracts/cockpit-client-surfaces.spec.ts` — same-version/readonly/blocked copy assertions
- AC8: `pnpm verify:closeout --files <code+tests>` — final receipt HIT for verify/test:spec/test:e2e/test:client:whole/test:page
