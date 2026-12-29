# Design

## Context

- Checked rejected: `R-037` (UI 只读不写盘), `R-038` (不接管 `composerSeat`), `R-042` (零硬编码 hex、双语键位对称、无字面量中文), `R-046` (浏览器探针留在 `probes/e2e/`).
- Touched DSH plugin plane: deterministic software plane (read-only host projections + client UI).

## Goals / Non-Goals

- Goals: 修复 `UI-03`, `UI-07`, `UI-08`, `UI-09`, `UI-10`, `UI-11`, `UI-12`, `UI-13`, `UX-01`（`Cases` 预览去重）, `UX-02`（洁净版 `FINAL`）, `UX-03`（示例打磨）, `UX-04`（设置图标与底部留白）。
- Non-Goals: 不改 `vendor/dsh/`；不修改 `specimens/cafe-payback/`；不打破 `FinalLink`、`SettingsEntry` 与后端 `pev.iteration === 'iter-1'` 既有契约。

## Decisions

1. **Future Schema (`v15+`) 显式区分**：`ProjectionData` 新增可选 `schema_compat?: 'supported' | 'retired' | 'future'`；当 `effectiveVersion > RUN_SCHEMA_VERSION` 时设为 `'future'` 且 `legacy: false`。`buildStudioDetail` 先校验 `isSupportedSchemaVersion(effectiveVersion)` 与方法可用性，异常/未来版本返回有界空 `StudioDetail`（HTTP 200）并把提示写入 `errors[]`，消除 `detail=studio` 400。
2. **`scopeOf` 兼容 v14 `owner: 'human'`**：后端 `process.ts` 将 `owner === 'user' || owner === 'human'` 统一识别为人工决策；前端 `process.tsx` 显示 `u = (counts.user ?? 0) + (counts.human ?? 0)`，使用 `canonicalSeatLabel`，并在渲染层剥离 `iter-` 前缀。
3. **保留 `SettingsEntry` 与 `FinalLink` 契约**：`SettingsEntry` 继续在空白与已绑定会话隐藏，改为在 `CockpitHub` 顶栏 `SurfaceHeader.actions` 增加次级设置图标按钮（`IconSettingsOutlineRegular`）。`FinalLink` 继续调用 `openDocument(..., 'deliverables/FINAL.md')` 并保留 `href="bizsim/final?specimen=cafe-payback"`，`?format=clean` 作为并列入口添加在 `CaseDocActions` 和 `DossierDeliverySection`。
4. **不在磁盘修改 `cafe-payback`**：`UI-09`/`UI-10` 全部在客户端展示层（去重 `(B-02)` 与 `/ monthly`、千分位、指标名上下文、隐藏空 `0→1` 差异卡、单次 `panelSpecimenNote`、隐藏 `暂无活跃问题卡`、显示 `预置只读示例`）修复，零影响 14 项 `SPECIMEN_GATES`。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| future / specimen / ready / compat_drift / blocked | Change 1 已覆 | `v15-future` 显示未来版本只读提示 | 离线示例隐藏空 `0→1` 与 `暂无活跃问题卡`，`panelSpecimenNote` 仅 1 次；敏感性去重并千分位 | `human` 计入、`canonicalSeatLabel`、去 `iter-` 前缀 | 顶栏次级设置图标可达；`.bsim-view--wide` 底部留白避开 `composerSeat` |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` icon | `IconSettingsOutlineRegular` | 在 `ui-primitives/src/client/icons/index.tsx` 导出 |
| `/bizsim/final?format=clean` | `packages/bizsim-pack/src/cockpit/routes.ts` | 路由原生支持 `format=clean`（无 HTML 注释高管视图） |

- [x] Failure & degraded error paths (`v15-future` `detail=studio`, `accept-pack` failure, missing `FINAL`) fail closed without unhandled rejection
- [x] Rapid double-click / race concurrency guarded
- [x] 390x820 + 900x760 + 1280x800 zero horizontal overflow & compact `CaseDocActions` threshold `< 460`
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- **直接改写 `specimens/cafe-payback/`**：可能牵动摘要与 14 项门禁校验，改为纯客户端格式化与展示判断。
- Promote to openspec/rejected/: no (reuses existing R-037, R-038, R-042, R-046 invariants without introducing a new rejected route)

## Risks / Trade-offs

- Raising `CaseDocActions` compact threshold from `< 300` to `< 460` collapses the bar earlier on split panes, preventing right-edge clipping at 900px without affecting 390px compact layout assertions.

## Migration Plan

none
