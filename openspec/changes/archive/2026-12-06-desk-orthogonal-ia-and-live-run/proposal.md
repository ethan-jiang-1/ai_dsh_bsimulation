# Proposal: desk-orthogonal-ia-and-live-run

## Why

在切片 1 完成 DSH 平台组合净化后，BizSim 客户端在推演进行态与空间信息架构上仍存在 6 类结构性困惑：① 右栏 `CockpitHub` 在 `SegmentedTabs` 混放 `简报 | 过程 | 设置` 并藏有幽灵 `decision` 分支（点击 `决策工作台` 把宽屏 `DecisionView` 硬塞进窄右栏且使分段栏失焦）；② 输入卡上方 `CaseProgressDock` 与同槽 `TodoPanel` 叠罗汉且推演中左下角仍显示只影响下一次推演的 `SettingsEntry`；③ 交付收官时 `DeliverableTurnCard` 与原生 `ui-deliverables` 重复显示 `FINAL.md` 预览按钮；④ 推演早期右栏 `not_ready` 以冷冰冰的「未就绪 + 缺失字段」报错态呈现；⑤ 右栏 Guide 中 BizSim 卡片 `order: 40` 排在通用欢迎卡下方，顶栏 `SessionHeaderChip` 弹层堆叠 5 项重复入口；⑥ 设置弹窗仍露出 `打开配置文件` / `显示代码工作视图`、输入栏下方残留 `ContextMeter` 百分比环且模型按钮外显 `· Low / Medium / High` 与 BizSim 商业档位制造双轨混淆。

## 可观察断言

- 入口: 用户打开 BizSim 推演进行中会话、历史只读会话、右栏面板与设置弹窗
- 看到: 右栏 `CockpitHub` 移除幽灵 `decision` 分支并收敛主分段栏为纯净双 Tab（`简报 | 过程`），`settings` 仅作为显式次级面板进入并带返回简报动作；右栏 Guide 提权至 `order: 5`；顶栏 `SessionHeaderChip` 弹层精简为 3 项；`CaseProgressDock` 收敛为商业问题单行阶段带并条件隐藏同槽 `TodoPanel`；已绑案件推演中隐藏左下角 `SettingsEntry`；`DeliverableTurnCard` 在同槽存在 `[data-presented-files-row]` 时静默重复 `FINAL` 预览按钮；推演早期 `not_ready` 升级为带实时阶段轨道的活现场卡；稳定语义 CSS 隐藏设置页 `打开配置文件`/`显示代码工作视图` 及输入栏 `ContextMeter`/模型外显力度后缀
- 反例: 恢复 `CockpitHub` `decision` 分支或 3-Tab `settings` 混放、移除 `SettingsEntry` 绑案隐藏、删除 `SURFACE_CSS` 的 `TodoPanel`/`ContextMeter`/`settings.action` 语义隐藏规则；对应客户端契约单测立即红灯

## What Changes

- Converge `CockpitHub` (`surfaces/cockpit-hub.mjs`): remove the ghost `decision` branch (`HUB_SECTIONS = ['brief', 'process', 'settings']`, never embedding wide `DecisionView` into the narrow right sidebar), render strictly 2 primary segmented tabs (`简报 | 过程`), and present `settings` cleanly as a secondary view with a one-click return bar when explicitly opened via `HeroOptionsEntry`, `SessionHeaderChip`, or `/bizsim`.
- Promote BizSim's additive right-sidebar Guide entry from `order: 40` to `order: 5` in `registration.mjs` (preserving `R-041` additive registration).
- Slim `SessionHeaderChip` popover (`surfaces/ambient.mjs`) to 3 orthogonal items (`brief`, `process`, `settings`) and prefer business question summaries over raw `case-<slug>` ids.
- Slim `CaseProgressDock` (`surfaces/ambient.mjs`): show commercial question summary + compact phase strip + warm HITL tag + single primary CTA in active runs; drop the broken `decision` sidebar button in readonly mode (converging readonly actions to `<= 2` buttons); silence co-mounted DSH `TodoPanel` via `[data-slot="conversation.input.dock"]:has(.bsim-dock) [data-testid="todo-panel"] { display: none; }` (zero impact on non-BizSim sessions).
- Hide active-run misplaced `SettingsEntry` (`surfaces/settings.mjs`) when a session is bound to an active case (`usePassiveProjection(sessionId)` has a bound run) in addition to `blank === true`, keeping pre-H0 sessions, `installHeadlessLocaleSync`, `HeroOptionsEntry`, `/pace`, and `/bizsim` intact.
- Deduplicate `DeliverableTurnCard` (`surfaces/ambient.mjs` + `shell.mjs`): tag the `FINAL` preview button (`.bsim-turn-card-final`) and hide it via `[data-slot="conversation.chat.turnTail"]:has([data-presented-files-row]) .bsim-turn-card-final { display: none; }` whenever DSH's native `ui-deliverables` card already presents deliverables in the same turnTail.
- Upgrade `briefNotReady` (`surfaces/brief.mjs`) for active in-progress runs into a live progress card with business question summary, active phase step rail, pending HITL highlight, and tucked technical disclosure.
- Add token-only, zero-`:nth-child`, zero-CJK-literal semantic CSS rules in `shell.mjs` to hide `settings.action` (`打开配置文件`), `DeveloperToolsRow` switch (`显示代码工作视图` / `Show coding view`), `ContextMeter`, and `ModelSelect`'s outer effort suffix while keeping `StateDot` and the internal menu intact.
- 明确不做：不修改 `vendor/dsh/`（守 `R-001`）；不用假 DOM 点击切换主画布 `conversation.view`（守 `R-042`，主画布 `决策台` 继续由原生双 Tab 栏 `[ 对话 | 决策台 ]` 切换）；不整体替换 `sidebar.right.tab.guide`（守 `R-041`）；全界面 14 处商业词表净化、案件卡 4 要素降噪与 `Process` 去重留给切片 `3/3`（`desk-commercial-language-and-closures`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: converge right-sidebar `CockpitHub` to 2 primary tabs (`brief | process`) without the ghost `decision` branch, promote additive guide to `order: 5`, upgrade active `briefNotReady` into a live progress card, hide `SettingsEntry` on case-bound sessions, slim `SessionHeaderChip` / `CaseProgressDock` / `DeliverableTurnCard`, and add semantic CSS purification for `TodoPanel`, `ContextMeter`, `ModelSelect` effort suffix, and developer settings rows.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`
- Compatibility: backward-compatible; all deep links (`section: 'settings'`, `/bizsim`, `/pace`, `HeroOptionsEntry`), pre-H0 `SettingsEntry`, and non-BizSim `TodoPanel` / `DeliverableTurnCard` fallbacks keep working cleanly.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `pnpm build:client`, `pnpm test`, `pnpm verify:fast`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-06-ux-v8-zero-confusion-decision-desk`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: 平台 bundle 声明净化（`1/3`）、客户端三域正交结构与活态收敛（`2/3`，仅 `cockpit/ui`）、商业词表与投影标签收口（`3/3`，`cockpit/ui` + `cockpit/projection`）严守 `R-049`（每变更 ≤ 2 能力域）且各自独立可验证。
- not_split_because: 右栏双 Tab 正交化、消除三层叠罗汉、消除双交付卡、隐藏推演中错位 `SettingsEntry`、升级 `not_ready` 活态卡、Guide 提权与语义 CSS 净化共同构成推演进行态桌面空间收敛闭环，拆碎会留下半重构过渡态。
- landing_order: 1. desk-native-purification -> 2. desk-orthogonal-ia-and-live-run -> 3. desk-commercial-language-and-closures

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- seam: ui
- bounded question: How does the BizSim client achieve orthogonal 3-zone IA, eliminate active-run dock stacking / double deliverable cards / misplaced composer settings, upgrade active `not_ready` to a live card, and suppress residual developer/telemetry chrome via stable semantic CSS without violating `R-001`, `R-037..R-043`?
- adjacent contracts: `cockpit/projection` (`3/3` enriches `run.question` and What-If KPI labels; `2/3` safely reads `p.run.question` with fallback to `p.run.id`)
- evidence seam: in-process client hook/render contract suites (`cockpit-client`, `cockpit-settings-client`, `cockpit-surface`, `cockpit-intake-concierge`), real 46-plugin `TestClient` whole-client suite (`dsh-whole-client.vitest.ts`), and `pnpm build:client` bundle check
- not in scope: full 14-item commercial dictionary rewrite, `Cases` 4-cue card declutter, `Process` section dedup, projection schema additions (`3/3`)
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- discovery entry: `packages/bizsim-pack/src/client/registration.mjs`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs` + `tests/contracts/cockpit-surface.spec.mjs`
