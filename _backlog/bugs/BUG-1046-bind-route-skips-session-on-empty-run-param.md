---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-route-boundary
---

# BUG-1046: `bindRoute()` skips `session=` resolution when URL contains empty `run=` (`?run=&session=...`)

## 症状

当请求 URL 同时包含空参数 `run=` 与合法已绑定 `session=`（如 `GET /bizsim/projection?run=&session=sess-1` 或 `GET /bizsim/final?run=&session=session-enter-1`）时，`bindRoute` 跳过 session 绑定解析，导致 `/bizsim/projection` 返回 `200 { code: 'no-run', run: null }`、`/bizsim/final` 返回 `404 { code: 'no-run' }`，而去掉 `run=` 后同一 session 正常返回绑定 case。

违反 `openspec/specs/cockpit/projection/spec.md` 中 session 绑定解析合同。

## 根因

`bindRoute`（`packages/bizsim-pack/src/cockpit/routes.ts`）使用正则 `!/[?&]run=/.test(req.url)` 判断请求是否已提供 `run` 参数。当 URL 含空 `run=` 时正则匹配为 true，提前跳过 `URL.searchParams` 解析与 `resolveRunForSession` / `resolveSessionRun`。

Boundary: 非空 `run=<path>` 仍须优先于 `session=`（不得被 session 绑定覆盖）；缺失或空 `run=` 且提供 `session=` 时应按 session 解析。

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`，`sess-1` 已绑定 `case-bind-empty`）：

1. 对照：`GET /bizsim/projection?session=sess-1`
2. 复现：`GET /bizsim/projection?run=&session=sess-1`
3. 复现：`GET /bizsim/final?run=&session=session-enter-1`

**Observed**:
- (1) `200`, `run.id = 'case-bind-empty'`
- (2) `200`, `{"code":"no-run","run":null}`
- (3) `404`, `{"error":"no run bound to this session","code":"no-run"}`

**Expected**:
- (2)(3) 与省略 `run=` 一致，通过 `session=` 解析出已绑定的 run。

## 本该红的检查

**缺失检查面：边界输入断言**。现有路由测试未覆盖 `?run=&session=...` 空查询参数组合。

## 修复编组

- 编组: cluster
- 同组: BUG-1034

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `bindRoute resolves session when run query param is empty`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`bindRoute`)
- `openspec/specs/cockpit/projection/spec.md`
