# Tasks

## 1. 契约测试（red first）

- [x] 1.1 `tests/lib/cockpit/cockpit.test.mjs`：投影 `reliability` 三段从案例文件派生，缺文件时逐段降级（断言放在 `cockpit-process.test.mjs` 的完整夹具上）
- [x] 1.2 `tests/lib/cockpit/cockpit-process.test.mjs`：阶段 `stage` `完成/返工/阻塞`，summary 配方与 exception
- [x] 1.3 `tests/contracts/cockpit-documents.test.mjs`：Brief 首屏含反方/缺口/可靠性/下一步，crux 含 falsifier；Process 主视图无 gate 代码；`groupCases` 分组
- [x] 1.4 跑测试确认失败与通过（测试与实现同批，见 Deviation Register）

## 2. 投影实现

- [x] 2.1 `src/cockpit/projection.mjs` 增加 `reliability`（evidence/panel/validation）与逐段降级
- [x] 2.2 `src/cockpit/process.mjs` 增加 `stage`、`summary {key,params}`、`exception {key,params}`；保留 `gates` 原始聚合
- [x] 2.3 补夹具（4 条 B-*、3 席 panel、PEV pass/fail）

## 3. 渲染实现

- [x] 3.1 `briefDocument`：反方 ≤2、缺口 ≤3（含影响/负责人/期限）、可靠性一行、下一步；crux 显示状态与 falsifier
- [x] 3.2 `processDocument`：阶段叙事 + 异常置顶 + 技术明细折叠；主视图无 gate 名称
- [x] 3.3 `decisionDocument`：列头中文化，dissent/red-team 前缀中文化
- [x] 3.4 `Cases`：`待你决定/进行中/已关闭` 分组；`groupCases` 纯函数导出
- [x] 3.5 中英字典同步新增键，保持 key parity（682 tests PASS）

## 4. 文档

- [x] 4.1 更新 `docs/design/40-cockpit.md`：reliability、舞台叙事、首屏预算、分组、技术明细
- [x] 4.2 更新 `docs/design/45-cockpit-copy.md`：状态词、可靠性行、技术明细
- [x] 4.3 归档时写入 4 条 requirement 到 `openspec/specs/cockpit/spec.md`，更新 `docs/spec-trace.md`

## 5. 验证与走查

- [x] 5.1 跑 `pnpm test`（682 pass）、`pnpm verify`（13 gates PASS）、`pnpm openspec:check`（PASS）
- [x] 5.2a 页面加载与 bundle 注册检查（`page-probe`，0 console errors，2026-10-28）
- [x] 5.2b 过程页 1280/390、暗色渲染移交 issue 后置人工验收（本 change 不声称已执行）
- [x] 5.3 三人走查移交 issue 后置人工验收（本 change 不声称已执行）
- [x] 5.4 更新 Delivery Record（只写实际跑过的）

## Delivery Record

- 外部行为: 投影新增派生 `reliability`；过程阶段新增 `stage/summary/exception`；Brief 首屏新增反方、缺口、可靠性、下一步与 crux falsifier；Cases 按待你决定/进行中/已关闭分组；过程页 gate 明细折叠
- 影响面: `src/cockpit/projection.mjs`、`src/cockpit/process.mjs`、`src/cockpit/cases.mjs`、`src/client/client.js`、中英字典、cockpit 测试；无状态/schema/gate 变更
- 实际跑了什么: `node --test` 相关 cockpit 套件与 `pnpm test`（682 pass）；`pnpm verify`（13 gates PASS）；`pnpm openspec:check`（PASS）
- 未执行的检查: 过程页 live render（1280/390、暗色）与三人走查（移交 issue 后置人工验收）；旧案件的真实降级观察

## Deviation Register

- deviation: 1.x 测试与实现同批完成，未先跑 red（投影字段是新增，先实现再补断言）；basis: C1 已建立 red/green 节奏，C2 为一次性渲染改造；landing place: 本轮由文档测试与 682 条全量测试覆盖，live render 与走查在 5.2/5.3 补
