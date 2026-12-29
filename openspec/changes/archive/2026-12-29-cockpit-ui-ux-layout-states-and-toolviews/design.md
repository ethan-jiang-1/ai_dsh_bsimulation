# Design

## Context

- Checked rejected: `R-037` (UI 只读投影不写案件文件), `R-038` (不接管 DSH composer/composerSeat), `R-042` (零硬编码十六进制色、全量双语词典键位对称、不写字面量中文), `R-046` (浏览器探针放在 `probes/e2e/`，不进入 `pnpm test`).
- Touched DSH plugin plane: deterministic software plane (client plugin UI + read-only Playwright probe).

## Goals / Non-Goals

- Goals:
  - 建立零新增 npm 依赖的 `probes/e2e/ui-sweep.ts` 常驻走查探针（复用 `vendor/dsh/apps/web/package.json` 的 `playwright` 与 `resolveChromeBin()`）。
  - 修复 `UI-01`, `UI-02`, `UI-04`, `UI-05`, `UI-06`, `UI-14`, `UI-15`, `UI-16`, `UX-01`（`BriefPulse`）, `UX-07`。
- Non-Goals:
  - 不修改 `vendor/dsh/`，不接管 `composerSeat`。
  - 不在此 Change 修改 `cockpit/projection` 或 `cockpit/decision-ui` 行为（归入 Change 2）。

## Decisions

1. **视觉走查探针复用 DSH 原生 Playwright**：`createRequire(path.join(repoRoot, 'vendor/dsh/apps/web/package.json'))('playwright')` 加载 `playwright@1.61.1`，Chrome 路径由 `probes/e2e/cdp-harness.ts` 的 `resolveChromeBin()` 提供。`--matrix` 沙箱启动前预写入 `ui-settings-general.welcomeNoticeVersion`（对齐 `vendor/dsh/apps/web/tests/scaffold.ts`），并通过 DSH API 注册沙箱工作区以避免预览弹窗遮挡和 `Cases` 空列表。
2. **对比度修复仅用 `--dsw-*` + `color-mix()`**：避免硬编码十六进制色（`R-042`），用 `color-mix(in srgb, var(--dsw-alias-state-*-primary) 72..78%, var(--dsw-alias-label-primary))` 同时改善亮色和暗色主题文本对比度，并将可读文本的 `--dsw-alias-label-tertiary` 提升至 `--dsw-alias-label-secondary`。
3. **`situation.ts` 故障优先级**：`corrupt` → `disconnected` → `sync_stale` → `breaker_tripped` → `pack_compat === 'incompatible'` → `blocked` → `!isTerminal && compatible_drift` → `pending_timeout`。终态（`closed`/`published`/`superseded`）绝不报 `compatible_drift`；`blocked` 优先于 `compatible_drift`。
4. **全 6 宿主工具卡片覆盖**：在 `expert/tool-views.tsx` 扩展 `BIZSIM_TYPED_TOOL_NAMES` 为 `['bizsim_calc', 'bizsim_state', 'bizsim_check', 'bizsim_case', 'bizsim_project', 'bizsim_transition']`，使用已在 `vendor/dsh/packages/client/ui-primitives/src/client/icons/index.tsx` 验证存在的图标（`IconFolderOpenOutlineRegular`、`IconLayersOutlineRegular`、`IconCheckCircleOutlineRegular`），并通过契约测试锁住与 `BIZSIM_DEEP_TOOL_NAMES` 的一致。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / superseded / blocked+drift / error | `superseded` 显示独立中性徽标且不显示 pending；重名标题显示 slug 消歧 | live `BriefPulse` 检查段徽标 `<= 3` 个，无 5-pill 堆积 | 对比度 token 升级、无硬编码 hex（行为改造留给 Change 2） | 布局/对比度继承 token 升级 | 进度坞标题与角标换行不裁切；交付卡片 `<BizSimMark>` 不挤压 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` icons | `IconFolderOpenOutlineRegular`, `IconLayersOutlineRegular`, `IconCheckCircleOutlineRegular`, `IconSettingsOutlineRegular` | 均在 `vendor/dsh/packages/client/ui-primitives/src/client/icons/index.tsx` 导出 |
| `vendor/dsh/apps/web/package.json` Playwright | `playwright` + `resolveChromeBin()` | 零新增依赖启动系统 Chrome 与 `ariaSnapshot()` |
| `vendor/dsh/apps/web/tests/scaffold.ts` notice ack | `ui-settings-general.welcomeNoticeVersion = '2026-09-28.1'` | 沙箱预置可消除开发者预览弹窗遮挡 |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- **另装一份 root Playwright**：浪费磁盘且与 `vendor/dsh` 版本漂移，改为复用 `vendor/dsh/apps/web/package.json`。
- Promote to openspec/rejected/: no (reuses existing R-042 and R-046 invariants without introducing a new rejected route)

## Risks / Trade-offs

- `color-mix()` 在老旧浏览器不支持，但 DSH 基于现代 Chromium 桌面/Web 端且仓库 `surface.css` / `studio.css` 已广泛使用 `color-mix(in srgb, ...)`。
- `Cases` 仅在标题重复时显示 slug，避免破坏既有 4-cue CaseCard 精简契约。

## Migration Plan

none
