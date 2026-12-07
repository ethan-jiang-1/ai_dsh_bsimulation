# Proposal: cockpit-relative-routes-and-proxy-guard

## Why

DSH 0.2.2 supports prefix-stripping reverse-proxy deployment (`dsh web --public-url https://host/ui/`) and enforces document-relative browser routes across its own web bundle (`vendor/dsh/scripts/verify-client-route-resolution.ts`). BizSim's client modules (`packages/bizsim-pack/src/client/**`) previously contained 17 root-absolute `'/bizsim/...'` `fetch(...)` / `href` literals, which escape `/ui/` to `/bizsim/...` and return 404 behind any prefix-mounted proxy.

## 可观察断言

- 入口: 在前缀剥离反代挂载（如 `http://127.0.0.1:<port>/ui/`）下打开 DSH Web BizSim 驾驶舱并触发 `/bizsim/workspace`、`projection`、`cases`、`run-settings`、`final`、`session/enter`、`intake/import` 等请求
- 看到: 所有浏览器请求以文档相对路径 `bizsim/*` 解析为 `/ui/bizsim/*`，经前缀剥离反代后准确命中宿主路由返回 200；同时根目录挂载（`/`）保持完全兼容
- 反例: 任一客户端源码写回 `fetch('/bizsim/cases')` 或 `href: '/bizsim/final?run=...'` 或通过 `window.location` 拼接基址，TypeScript AST 路由守卫 `tests/contracts/client-route-resolution.spec.mjs` 与前缀反代对照测试立即转红

## What Changes

- 将 `packages/bizsim-pack/src/client/` 全部 17 处根绝对 `'/bizsim/...'` 请求与 `href` 字面量改为文档相对路径 `'bizsim/...'`（涉及 `helpers.mjs`, `store.mjs`, `settings.mjs`, `settings-sync.mjs`, `primitives.mjs`, `surfaces/{doc-actions,viewer-lock,intake-actions,actions,brief}.mjs`），并重编 `packages/bizsim-pack/client/client.js`。
- 新增 `tests/contracts/client-route-resolution.spec.mjs`：移植 DSH 0.2.2 `verify-client-route-resolution.ts` TypeScript AST 静态路由解析守卫（含负例反证）与真实 loopback 前缀剥离反代实测（`/ui/bizsim/*` 200 vs `/bizsim/*` 404）。
- 同步更新客户端合同测试与 `probes/e2e/dom-replay.mjs` 中的浏览器侧 fetch stub 匹配规则（保持宿主 HTTP 路由注册 `/bizsim/*` 不变）。
- 明确不做：不改变任何宿主端 HTTP 路由路径或权限语义；不修改 `vendor/dsh`；不引入任何新运行时依赖。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/**`, `packages/bizsim-pack/client/client.js`, `tests/contracts/client-route-resolution.spec.mjs`, `tests/contracts/cockpit-*.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tests/contracts/README.md`, `checks/test/suite-census.json`
- Compatibility: 100% 向后兼容根目录 `/` 部署（相对路径在 `/` 下解析为 `/bizsim/*`），同时新增对 `/ui/` 等任意前缀反代部署的完整兼容。
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:mutants`, `pnpm export-dist`, `pnpm test:mutants --record-baseline`.

## Decomposition

- source_issue: `2026-12-07-dsh-0-2-2-detective-tooling-and-routes`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: 变更 1 仅改仓内开发工具/测试/探针；变更 2 涉及发包代码 `packages/bizsim-pack/src/client/**` 与 `client/client.js`，需 `--conforms-to` 回归证明及洁净树 `export-dist` + `test:mutants --record-baseline` 收口。
- not_split_because: 17 处客户端路由改造与其 AST/反代守卫属于同一个客户端路由相对化契约，不可拆分。
- landing_order: 1) dsh-022-dev-tooling-and-detective-tests (archived) -> 2) cockpit-relative-routes-and-proxy-guard

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: 如何让 BizSim 客户端全部 HTTP 请求与链接在 DSH 0.2.2 根挂载与 `--public-url` 前缀反代挂载下均可正确解析并永久防止根绝对路径回潮？
- adjacent contracts: `cockpit/ui`, `cockpit/projection`, `platform/host-boundary`
- evidence seam: TypeScript AST 静态扫描（`tests/contracts/client-route-resolution.spec.mjs`）+ loopback 前缀剥离反代实测 + 66 插件整端客户端（`dsh-whole-client.vitest.ts`）+ 真 Chrome DOM 回放（`dom-replay.mjs`）
- not in scope: 宿主端 HTTP 路由路径注册（保留 `/bizsim/*`）、`vendor/dsh` 修改、任何新增 npm 依赖
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/` + `tests/contracts/client-route-resolution.spec.mjs`
- discovery entry: `tests/contracts/client-route-resolution.spec.mjs`
- earliest capture layer: `tests/contracts/*.spec.mjs` (spec lane, milliseconds)
