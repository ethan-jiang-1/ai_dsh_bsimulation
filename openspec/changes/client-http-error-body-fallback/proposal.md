# Proposal: client-http-error-body-fallback

## Why

- `BUG-247`: `packages/bizsim-pack/src/client/surfaces/actions.mjs` calls `response.json().then(...)` directly on non-OK HTTP responses in `openCase` (`/bizsim/session/enter`) and `createNewCase` (`/bizsim/cases/new` and `/bizsim/session/enter`). When an upstream/proxy returns a non-JSON error body (e.g. HTTP 502 HTML or an empty body), `response.json()` throws raw `SyntaxError` instead of falling back to `Error('HTTP ' + response.status)`.

## 可观察断言

- 入口: `openCase`、`createNewCase`（`packages/bizsim-pack/src/client/surfaces/actions.mjs` 及打包产物 `client.js`）
- 看到: 当 `/bizsim/cases/new` 或 `/bizsim/session/enter` 返回非 2xx 且 `response.json()` 拒绝（如 502 HTML/空响应体）时，均拒绝为 `Error('HTTP 502')`；当返回合法 `{ error: ... }` JSON 错误体时，仍优先抛出 `body.error`。
- 反例: 若移除 `readHttpError` 的 `.catch` 兜底，`tests/contracts/cockpit-client.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`: extract `readHttpError(response)` using `response.json().catch(() => null)` before reading `body && body.error ? body.error : 'HTTP ' + response.status`, and use it across `openCase` and `createNewCase`.
- `packages/bizsim-pack/src/client/client.js`: regenerate client bundle via `pnpm build:client`.
- `tests/contracts/cockpit-client.spec.mjs`: add `openCase and createNewCase fall back to HTTP status when error response body is not JSON`.
- 明确不做：不改变合法 JSON `{ error }` 的错误信息优先级，不改变正常 200 JSON 响应或取消路径逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: fall back to `HTTP <status>` errors when case-creation or session-enter HTTP errors carry non-JSON bodies.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`
- Compatibility: valid `{ error }` JSON error responses and 2xx JSON responses behave identically.
- Acceptance: `node --test tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/*.spec.mjs`, `pnpm backlog:prove-red BUG-247-client-actions-crash-json-on-http-error-body`.

## Decomposition

- source_issue: `BUG-247-client-actions-crash-json-on-http-error-body`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix in `actions.mjs`.
- not_split_because: one card, one client action HTTP error handling path.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- seam: ui
- bounded question: Do `openCase` and `createNewCase` fall back to `HTTP <status>` instead of rejecting with `SyntaxError` when an error response has a non-JSON body?
- adjacent contracts: `settingsFailure` (`client/settings.mjs`), `store.mjs`, `client.js` bundle.
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`.
- not in scope: `SettingsTab` / `ProcessTab` null state rendering (`BUG-243`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- discovery entry: `tests/contracts/cockpit-client.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs` (`spec`)
