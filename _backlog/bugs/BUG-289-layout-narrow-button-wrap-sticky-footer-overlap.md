---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-289: Cases 按钮换行/搜索框过窄、粘性页脚遮挡与窄分屏头部碰撞

## 症状

经 Wave 1–3 全量多视口（1440 / 1280 / 960 / 390 + 分屏窄右栏）截图复审，发现四处紧密相关的视觉排版破版与遮挡：

1. **`Cases` 右侧预览头部按钮换行与搜索框过窄**：在 `1280×820` 桌面视图中文下，`.bsim-cases-detail-head` 的「打开」与「收起预览」按钮被挤压竖直折行成两行（「打\n开」、「收起预\n览」），在 `390×844` 移动端下更加严重；同时右侧栏主面板的搜索框（`DshInput`）实测宽度仅 `158px`，导致占位文字被硬截断为「搜索案件、问题或工作」/「Filter cases, questions」（缺失后半截）。
2. **粘性页脚 `.bsim-footer` 背景色不匹配与内容裁切**：在 `Cases` 详情画布（背景为 `--dsw-alias-bg-module-platform`）以及右栏 `Process` / `Brief` 长内容滚动时，`.bsim-footer` 仍硬编码 `background: var(--dsw-alias-bg-base)` 且直接悬浮贴底，形成一道与卡片底色冲突的色带并从正中间拦腰裁断下方折叠的 `技术明细`、`你的决定` 问题框或 Hero 卡片。
3. **分屏预览时窄右栏头部标签碰撞与 Tab 文字截断**：通过 `DeliverableTurnCard` 点击「分屏预览 FINAL」同时打开中间原生文档分屏窗格后，压缩后的右侧 `BizSim` 面板内，`SurfaceHeader` 中的 `[有已记录的缺口]` 标签与 `12分钟前` 时间戳发生文字重叠碰撞；顶部 `DshSegmentedTabs` 中的「过程」被挤压截断为「过..」。
4. **无宿主 primitives 回退模式 390px 横向溢出**：当缺省宿主 `ui-primitives` 仅走本地回退 CSS 时（如脱离宿主测试渲染场景），`Cases` 页面在 `390×844` 下会横向溢出超过视口边界（实际宿主环境下有额外外层样式约束而勉强不溢出但仍纵向叠压）。

## 根因

- **Trigger → Mechanism → Symptom**:
  - `packages/bizsim-pack/src/client/shell.mjs` 的 `SURFACE_CSS` 与 `cases.mjs` 为 `.bsim-cases-detail-head` 按钮容器缺少 `flex-shrink: 0` 与 `white-space: nowrap`、搜索外层缺宽撑满约束（`.bsim-search-row > * { width: 100%; }`）；
  - `.bsim-footer` 统一固定使用了 `--dsw-alias-bg-base` 而非继承所在面板表面背景（如 `.bsim-cases-detail` 内用 `--dsw-alias-bg-module-platform`），且未加清晰分隔或改为正常文档流/留足安全间距；
  - `SurfaceHeader` 在 300px 级窄右栏宽度下左标题 + tag 与右侧时间同时强制 `white-space: nowrap` 且无 `overflow` 退让机制；`.bsim-cases-page`（`height: 100%; overflow: hidden`）在 `max-width: 820px` 媒体查询下保持单列却仍锁死滚动嵌套。
- **Adjacent boundaries**: 调整 `SURFACE_CSS` 与容器 flex/grid 规则时，不得破坏 `CockpitShell` 既有高度 100% + `minHeight: 0` 独立滚动区布局契约与全部无 hex token 门禁。
- **Falsifiable observation**: 依次检查修复后同视口截图（1280 桌面、`390×844` 手机、开分屏预览后窄右栏），若按钮不换行、搜索框占满 `.bsim-cases-master` 宽度、`.bsim-footer` 无错色贴条截断、分屏窄边栏标题与时间不重合碰撞，则证明本因已彻底解决。

## 复现

1. 在 `1280×820` 打开 `Cases` 并选中 `case-nogo` / `case-blocked`，检查 `.bsim-cases-detail-head` 按钮与搜索框（截图：`runtime/e2e/audit/wave3d/02-en-cases-blocked.png`、`wave2/02-cases-preview-dark.png`、`wave3d/report.json` `searchWidth: 158`）。
2. 在 `390×844` 打开 `Cases` 并选中案件（截图：`runtime/e2e/audit/wave2/02-cases-390.png`、`wave1/cases-zh-light-390.png`）。
3. 滚动 `Process` / `Brief`（截图：`runtime/e2e/audit/wave1/hub-process-zh-dark.png`、`wave2b/state-case-nogo.png`）。
4. 在绑定 `case-rich` 的活跃会话点击「分屏预览 FINAL」并在窄右侧栏切换 `简报` 与 `过程`（截图：`runtime/e2e/audit/wave3/03-live-final-preview.png`、`wave3/04-live-process.png`）。

## 本该红的检查

- 既有无头测试不测量真实渲染后按钮高度、元素 `getBoundingClientRect()` 碰撞或输入框宽度；`dom-replay.mjs` 只回放固定宽度的 `Decision` 单卡，未测 390px 窄端、`Cases` 与分屏窄右栏。

## 修复编组

- 编组: solo
- 不并组: 集中在 `shell.mjs` + `cases.mjs` + `primitives.mjs` 的 CSS/布局弹性约束。

## 修好判据

- 桌面 1280 与手机 390 下 `CaseDetailPane` 按钮保持单行不折字、搜索输入框撑满可用宽度且完整显示占位提示；
- `.bsim-footer` 不出现违和色条或文字拦腰截断；
- 开文档分屏预览压窄右栏时，`SurfaceHeader` 与 `DshSegmentedTabs` 不发生文字重影碰撞或单字截断；
- 390px 在无宿主 primitives 降级样式下同样零横向滚动条溢出。
- 永久回归: `probes/e2e/dom-replay.mjs` :: `no horizontal overflow, no button wrapping, and no rect overlap across 1280/390/split viewports`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/shell.mjs`（`SURFACE_CSS`：`.bsim-footer`、`.bsim-cases-page`、`.bsim-cases-detail-head`、`.bsim-search-row`、`.bsim-header-*`）
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseDetailPane` 头部容器、`DshInput` 外层）
- `packages/bizsim-pack/src/client/primitives.mjs`（`SurfaceHeader`）
