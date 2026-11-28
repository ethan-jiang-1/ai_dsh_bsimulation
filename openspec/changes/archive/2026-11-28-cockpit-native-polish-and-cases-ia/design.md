# Design

## Context

`vendor/dsh/packages/client/ui-primitives/src/SegmentedTabs.tsx` 使用内联 `gridTemplateColumns: repeat(N, minmax(0, 1fr))` 与 `.indicator { transform: translateX(selectedIndex * 100%) }` 定位白色选中胶囊。此前 `shell.mjs` 为避免窄栏换行覆盖了 `.bsim-segmented [role="tablist"] { display: flex }`，破坏了 Grid 等宽轨道从而导致滑块飘移。同时，`vendor/dsh/packages/client/ui-theme/src/styles/design-platform.css` 与 `vendor/dsh/docs/web-styling.md` 规定浮层使用 `border: 0; box-shadow: var(--dsw-elevation-panel)`、胶囊圆角配 `corner-shape: round`、主文字使用 `--dsw-alias-label-primary`。

## Goals / Non-Goals

- **Goals**:
  - 100% 恢复 DSH 原生 `SegmentedTabs` Grid 布局与 `Button`/`Input`/`MenuSurface` 视觉质感；
  - 消除右栏四层嵌套头，使右栏标题与 3 个页签紧凑易读；
  - 将 `Cases` 改造为对齐 `ui-schedule/TaskManagerPage` 的居中单列 + 按需分栏预览，突出决策问题；
  - 将 `Settings` 升级为卡片式单选按钮组（`role="radiogroup"`/`role="radio"`），保持键盘可达性与原有持久化行为；
  - 将 `not_ready` 转化为商业人话清单 + 折叠原始字段 + 可选草稿引导。
- **Non-Goals**:
  - 不修改 `vendor/dsh/`；
  - 不改 `state.json` 或新增后端写接口；
  - 不引入超过 400 行的客户端单文件（提前拆分或保持精简）。

## Decisions

1. **Grid `SegmentedTabs` 兼容窄栏方案**：移除 `[role="tablist"] { display: flex }`，保留宿主 `display: grid; gridTemplateColumns: repeat(3, minmax(0, 1fr))`，通过短标签（`简报 / 过程 / 设置` | `Brief / Process / Settings`）、`padding-left/right: 6px`、`font-size: 13px` 和 `min-width: 0; overflow: hidden; text-overflow: ellipsis` 在窄右栏保持单行等宽对齐。
2. **`CockpitHub` 单头收敛**：由 `CockpitHub` 订阅同一 `useProjection(cwdKey(props, cwd))`（零新增网络请求，复用同一缓存），统一渲染顶部 `SurfaceHeader`（含 `BizSim`、阶段/案件 ID、就绪标签与更新时间）；`Brief` 与 `ProcessTab` 在 `props.embedded === true` 时不再重复渲染 `SurfaceHeader`。
3. **`Cases` 条件分栏**：未选中案件时仅渲染 `.bsim-cases-master`（内层 `.bsim-cases-inner` 居中 `max-width: 960px`），彻底移除右侧 42% 空白 `CaseDetailPane`；点选卡片后 `.bsim-cases-page--detail` 激活双栏 Grid 展开 `CaseDetailPane`。
4. **`briefNotReady` 的 Hook 安全折叠设计**：`tests/contracts/cockpit-documents.spec.mjs` 直接以函数调用 `b.briefNotReady(...)` 而不经过 Hook 运行时。因此将 `React.useState` 隔离到子组件 `NotReadyTechDetails` 中，使 `briefNotReady()` 本身保持无 Hook 纯元素树构造，并在 `DshDisclosureRow` 有宿主 `DisclosureRow` 与原生 `<details>` 两条路径时均安全工作。
5. **保留 `SETTINGS` 既有外部名称与 `.bsim-button` 降级样式**：`settings.title` 维持 `推演设置` / `Run settings` 以满足既有载体契约；`shell.mjs` 保留 `.bsim-button` CSS 规则仅服务 `DshButton` 无宿主时的 `<button>` 降级分支，而全部组件调用点停止向 `DshButton` 透传 `bsim-button`。

## Alternatives

- **替代方案 A**：在 `CockpitHub` 改用 `SegmentedControl` 替代 `SegmentedTabs`。未采用：现有 `cockpit` spec 与 `cockpit-client.spec.mjs` 明确围绕 `DshSegmentedTabs` 测试，且恢复 Grid 即可 100% 修复原生 `SegmentedTabs` 指示条。
- **替代方案 B**：在 `Cases` 未选中时把右侧空盒改成欢迎图文占位。未采用：`vendor/dsh` 官方标杆 `TaskManagerPage` 已验证“未选满宽居中、选中分栏”对宽/窄屏扫描效率最高。

## Risks / Trade-offs

- 移除 `CaseDetailPane` 的空占位以及替换 `<input type="radio">`、更新 `.bsim-segmented` 规则会影响既有 E2E 探针（`journey.mjs`、`cockpit-shot.mjs`、`dom-replay.mjs`）和契约测试里的 DOM 选择器；本变更同步更新所有关联测试与探针并在真实 Chromium 下验证。
- `shell.mjs` 与 `cases.mjs` / `brief.mjs` 接近 400 行上限，需控制 CSS 紧凑度与辅助函数规模，确保所有 `.mjs` ≤ 400 行。
