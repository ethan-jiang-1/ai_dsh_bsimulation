# Design

## Context

- Plane: deterministic software plane（客户端首屏 UI + 宿主默认工作区引导）
- Checked rejected: `R-037`, `R-038`, `R-039`, `R-040`, `R-041`, `R-042`, `R-043`, `R-045`, `R-001`, `R-009`, `R-059` — 全部遵守，未触碰任何已否决路线。

## Goals / Non-Goals

- **Goals**:
  1. 落实红蓝对抗终审定案 **UX v11-Final**：平等尊重决策者语气、Hero 副标题单次预览路径（守 `cockpit-copy.md` Rule 6）、瘦身 3 卡去除 `.bsim-v7-head` 与重复 `.bsim-intake-formats`、点卡 2 切换 `placeholder.idea` 并自动聚焦输入框（零 `setDraft`）、草稿态展示中性提示 + 唯一「清空草稿」按钮、`HeroOptionsEntry` 以 0px 额外高度附带待处理案件计数。
  2. 修补 `bootstrapDefaultWorkspace`：当 `BSIM_WORKSPACE` 显式指向默认托管叶名（默认 `default-bsim-workspace`）时，在首次冷启动与已有历史注册路径上均调用 `applyDefaultWorkspaceTitle` 命名为 `'BizSim'`，自定义目录名保持原样。
- **Non-Goals**:
  - 不修改 `vendor/dsh/`。
  - 不增加 4 步 Trust Strip、独立构思便签卡、行业 pill 嵌套按钮或熟手自动折叠状态机。

## Decisions

1. **草稿脱困机制（`QuickstartDock` + `InputActions.persistDraft`）**：
   - 在 `packages/bizsim-pack/src/client/contract/types.ts` 中为 `InputActions` 补充可选 `persistDraft?: (() => void) | undefined`（与 `vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` L297 真实导出对齐）。
   - 当空白 Lead 会话 `hasDraft && !hasDoc`（且不匹配 `RESUME_CASE_DRAFT_RE`）时，`renderCueBanner` 渲染单行 `.bsim-intake-cue`：左侧中性提示 `intake.cue.draftReady`，右侧唯一按钮 `intake.draftClear`（仅在 `typeof inputActions?.setDraft === 'function'` 时显示），点击后执行 `inputActions.setDraft('')`、`inputActions.persistDraft?.()`，并重置 `composerPlaceholderMode` 为 `'default'`，同时聚焦输入框。
   - 不在草稿条放重复的「导入资料」或「先看案例」按钮：当 `showEmptyGuide === false` 时，`ImportFolderEntry` 已自动在左下角 `conversation.input.left` 显现，且上方 `HeroOptionsEntry` 已有 `原理与案例 ↗`。
2. **空白三卡瘦身与卡 2 自动聚焦**：
   - 删除 `.bsim-v7-head`（`商业推演幕僚接待台` 标题行及孤立收起钮）与底部重复的 `.bsim-intake-formats` 行；保留 `<section className="bsim-intake-strip" aria-label={tr(t, 'intake.title')}>` 语义可达性（将 `intake.title` 净化为 `商业推演起步` / `Start a simulation`），同步清理 `surface.css` 中不再使用的 `.bsim-v7-head`、`.bsim-v7-title`、`.bsim-intake-formats` 规则与未再使用的 `dismissedBySession` 死状态及未使用字典键（`intake.singleHint`、`quickstart.dismiss` 等逐一核查是否仍有消费者后再删，避免误删跨模块引用）。
   - 点击卡 2 激活 `idea` 占位模式时，严守 `BUG-1202` 绝不调用 `setDraft`；随后通过轻量无副作用辅助函数 `focusComposerEditor(triggerEl)` 在最近的 `[data-composer-seat]`（或 `document` 回落）查找可编辑 `[contenteditable="true"]` / `textarea` 执行 `.focus()`（无节点或抛出时静默跳过，不做任何假点击）。
   - 当 `!hasDraft && !hasDoc && ideaActive` 时，顶部不再重复弹出旧的 `intake.cue.ideaOnly` 长条——光标处紧邻的 `intake.placeholder.idea` 已直接给出具体商业示例提示。
3. **`HeroOptionsEntry` 0px 待办计数**：
   - 复用 `packages/bizsim-pack/src/client/contract/cases.ts` 的唯一事实源 `rowNeedsHuman(row)` 统计 `needsYouCount`（跳过 `row.error` 行，与 `groupCases` 完全一致）。
   - 当 `casesCount > 0`：若 `needsYouCount > 0`，渲染 `intake.hero.casesLinkPending`（`历史案件 ({count} · {pending} 待处理) ↗` / `Cases ({count} · {pending} needs you) ↗`）；否则保持 `intake.hero.casesLink`（`历史案件 ({count}) ↗` / `Cases ({count}) ↗`）。
4. **开发态默认工作区友好标题（`default-workspace.ts`）**：
   - 在 `bootstrapDefaultWorkspace` 中新增小判断：`const expectedLeaf = resolveDefaultWorkspaceDirName(options)`；当 `source === 'default'`，或 `source === 'env'` 且 `path.basename(target) === expectedLeaf` 时，均调用 `applyDefaultWorkspaceTitle(ctx, registry, entity, expectedLeaf)`，覆盖冷启动与已有历史注册（`already` / `create`）两条路径，同步更新返回的 `workspace.title`。
   - 对用户自定义目录名（如 `/tmp/my-startup`），`path.basename(target) !== expectedLeaf`，完全不触发改名；重名守卫与 `setTitle` 异常 warn 降级保持不变。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` (0 or N cases, empty draft) | Unchanged (`Cases` hub) | Unchanged | Unchanged | Unchanged | Native composer active; `conversation.input.placeholder` shows commercial prompt; `input.dock` shows slim 3-card row (no `.bsim-v7-head`, no `.bsim-intake-formats`); `HeroOptionsEntry` shows `Cases (N · P needs you)` when `P > 0` |
| `blank_intake` + idea card active | Unchanged | Unchanged | Unchanged | Unchanged | `placeholder` switches to concrete commercial example and composer focuses; zero `setDraft` / zero `submit`; `aria-pressed="true"` |
| `blank_intake` + restored/typed draft (`!hasDoc`) | Unchanged | Unchanged | Unchanged | Unchanged | 3 cards collapse to 1-line neutral cue + single `Clear draft` button (`setDraft('')` + `persistDraft?.()`); `ImportFolderEntry` reappears at `conversation.input.left` |
| `ready` / `not_ready+HITL` / `legacy` / `error` / non-Lead / readonly viewer | Unchanged | Unchanged | Unchanged | Unchanged | `QuickstartDock` & `conversation.input.placeholder` decline (`null`), preserving existing 4-guard isolation and readonly composer lock |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `InputActions` | `vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` (`setDraft`, `persistDraft`, `submit`) | `persistDraft()` flushes cleared draft to `localStorage` (`dsh.conversation.<sessionId>`) so reload does not resurrect stale text |
| Blank Hero layout | `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationRoot.module.css:777-782` | `.scrollBody` uses `justify-content: center; overflow-y: auto`; slimming `input.dock` keeps 1280×800 (~360px) and 390×820 (~565px) well within viewport with zero top clipping |
| Workspace registry | `packages/bizsim-pack/src/host/default-workspace.ts` (`entity.setTitle`) | Calling `applyDefaultWorkspaceTitle` on `source === 'env'` when basename matches default leaf reuses existing duplicate-title guard and warn fallback |

- [x] Failure & degraded error paths (`setTitle` throw / missing `persistDraft` / missing composer DOM node) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (existing `createLatestAction` on folder import unchanged; clear-draft is idempotent)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified (`focusComposerEditor` on idea-card activation)

## Alternatives

1. **在 `input.dock` 增加 1 行 4 步 Trust Strip + 卡 2 构思便签 + 卡 3 行业 pill + 熟手自动折叠（UX v11 初稿）**：经隔离红蓝对抗否决——违反 `cockpit-copy.md` Rule 6、在 1280×800 触发 flexbox 顶裁、390×820 将输入框挤出首屏、破坏 `workspace-ui` `zero or more cases` 契约并引入异步 CLS 闪跳。
2. **仅改文案不做草稿清空按钮**：无法根治浏览器 `localStorage` 恢复旧草稿把首屏入口长期隐藏的真实痛点。
- Promote to openspec/rejected/: no (红蓝对抗的否定项已完整记录在本变更 design.md 与归档研究中，已有 cockpit-copy.md Rule 6 与 R-038/R-039/R-042 覆盖架构护栏，无需新增重复 R-NNN)

## Risks / Trade-offs

- 移除 `.bsim-v7-head`（含收起按钮）与 `.bsim-intake-formats` 后，既有测试中检查旧文案/旧类名的断言需同步更新为新契约断言；移除冗余收起按钮后，空白态本身高度已缩减约 60–70px 且一旦输入即自动收起为单行，不再需要孤立的 dismiss 按钮。
- `BSIM_WORKSPACE` 仅在叶名严格匹配 `resolveDefaultWorkspaceDirName`（默认 `default-bsim-workspace`）时设置 `'BizSim'`，确保用户显式传入的业务项目目录名不受任何影响。

## Migration Plan

none
