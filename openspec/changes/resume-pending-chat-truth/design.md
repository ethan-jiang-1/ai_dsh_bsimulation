# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1200` | 只读复盘栏点「在新建对话中继续回答」，真实 DSH strict Cordis context | `requestResumeDraft` 直接读 `ctx.conversation` 抛 `cannot get property "conversation" without inject`，draft 不进 composer | `tests/contracts/client-strict-context-matrix.spec.ts` :: `resumePendingCaseInChat reads conversation through ctx.get on a strict Cordis context and inserts the draft` |

## Context

- `packages/bizsim-pack/src/client/contract/viewer-lock.ts` 的 `requestResumeDraft` 是唯一直接读 `ctx.conversation` 的地方；插件 `inject` 是 `slots/sessions/sidebarRightTabs/sidebarRight/locale/workspaces`，不含 `conversation`。
- Cluster boundary: BUG-1200 is solo (host-contract-assumption); BUG-1201 is the same user flow but a different contract family (client-derived-state-stale) and is not carried.
- Checked rejected: none: `pnpm openspec:rejected --domain cockpit` 的 R-043..R-046 都不涉及该读法；修法不改 bundle 形式、不改 route、不把浏览器加进 `pnpm test`。
- deterministic software plane.

## Goals / Non-Goals

- Goal: 让 `resumePendingCaseInChat` 在真实 strict Cordis context 上通过 `ctx.get('conversation')` 读到 input，draft 进入 composer。
- Non-goal: 不改 session 模式分类 / composer lock（BUG-1201 另卡），不改 `vendor/dsh/`。

## Decisions

- 与同文件 `installReadOnlyViewerComposerLock` 的读取顺序一致：`typeof ctx.get === 'function' ? ctx.get('conversation') : ctx.conversation`。
- 不加新 helper/抽象：只有一处需要改。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank viewer + pending HITL → 点 resume | unchanged | unchanged | unchanged | unchanged | draft 进入 composer；只读锁仍由 BUG-1201 处理 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| Cordis Context strict proxy (`ctx.get` vs `ctx.<service>`) | `node_modules/@deepseek-ai/cordis/src/reflect.ts` | yes: 真实 sandbox 点击产生同一错误 |

- [x] Failure & degraded error paths: strict context 不再抛错；`.catch` 的 reportClientWarn 路径保留
- [x] Rapid double-click / race concurrency: 本改动不改调度顺序
- [x] Layout/CSS untouched
- [x] Keyboard Enter / Escape behavior untouched

## Alternatives

- Promote to openspec/rejected/: no (contract-conforming local bug fix)

## Risks / Trade-offs

- `ctx.get('conversation')` 在服务未注册时返回 undefined，函数仍 early-return（与改前 fallback 语义一致）。

## Migration Plan

none
