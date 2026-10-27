# Issue: 真实 DOM 页面 gate（A− Phase 3）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

Phase 2 的 keyless 套件能证明数据和契约，但 cockpit 的 UI 仍只由 fake React 树和人工
`page-replay` 覆盖。A− 的测试类型矩阵需要一个**真实浏览器 DOM** gate，且不能依赖模型。

P3a spike 已试：用 npm `dsh` + 临时 home + 手工 session/cache 启动真实页面，会被
onboarding/凭据与 session-projcache 挡住；未形成可重复的 fixture。改用 P3b：用真实的
React/ReactDOM 渲染 `client.js` 导出的 `decisionDocument`，在真实 Chrome 中加载、
执行、截图并断言 DOM；不伪造 DOM，也不依赖 DSH host/model。

## 当前情况

- `tests/contracts/cockpit-documents.test.mjs` 是 fake React 树，不是真实 DOM。
- `probes/e2e/page-replay.mjs` 是人工探针，需要已构建 dist + 已存在 session，不能进 CI。
- 根/`vendor` 的 pnpm store 已有 React 18.3.1 和 ReactDOM 18.3.1；Chrome 可用。
- P3a 的失败证据：临时 home 页面停在 onboarding modal，sidebar 无 session；不把 dev
  home 的凭据/缓存提交进仓库。

## 方案与取舍

- 新增 `probes/e2e/dom-replay.mjs`：加载真实 `client.js` 的 factory，调用
  `decisionDocument`，用 ReactDOMServer 渲染到 HTML，再用真实 Chrome `--dump-dom`
  和 `--screenshot` 验证。使用 `tests/fixtures/brief/valid.json` 作为 authored brief。
- 断言：`.bsim-doc` 存在、`case-fixture` 和 `recommendation.conditional_go` 可见、
  不含 `undefined`/`[object Object]`；报告写 JSON/PNG。
- 新增 `pnpm test:page`；CI 增加 `dom-smoke` job（ubuntu + Chrome，无模型）。
- 明确不做：不依赖 DSH host、不启动 model、不提交凭据/session cache、不把 P3b 说成
  完整 DSH 页面；P3a 保留为后续 trigger。

## 验收标准

- `node probes/e2e/dom-replay.mjs` 在 Chrome 下绿，输出 report 和 PNG。
- `pnpm test:page` 可用；CI `dom-smoke` job 可运行。
- `pnpm verify` 13 gates、`pnpm test` 645 不变；无产品行为变化。
- 文档明确 P3b 的边界：真实 DOM/CSS，但不是 DSH slot/host 的完整页面。

## Change map
- change_count: 1
- changes: `2026-10-28-real-dom-gate`
- why_this_many: 一个 test-infra 交付面；P3a/P3b 是同一 gate 的两个候选，不拆成两个 change。
- not_split_because: script、CI、报告和文档共享同一验收；拆开会留下半个 gate。
- landing_order: `2026-10-28-real-dom-gate`

## 落地关联

- change: `2026-10-28-real-dom-gate` (archived 2026-10-28)
