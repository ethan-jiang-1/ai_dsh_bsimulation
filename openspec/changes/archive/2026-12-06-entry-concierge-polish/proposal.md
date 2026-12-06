# Proposal: entry-concierge-polish

## Why

在完成预设直进 `BizSim Lead` 与平台层去 IDE 化（`1/2`）之后，商业用户在空白首屏与零案件状态下仍面临五处界面摩擦：① 左下角常驻 `[推演设置 · 自动] [▾]` 拆分按钮且工具栏与 `QuickstartDock` 同时存在 2 个「资料文件夹」按钮，控件重复拥挤；② `QuickstartDock` 用外框包住 45 字长说明，零案件时还暴露「看一份成品简报」跳进空 `Cases` 造成断链，示例体验只写草稿而不一键启动；③ 空白态直接隐藏 `SettingsEntry` 会切断 `syncSettingsLocale` 向 `runs/_run-settings.json` 的接口语言同步；④ `Cases` 空态文案仍使用「还没有案件工作区 / 选择项目目录」等工程术语；⑤ 通用 `default-workspace` 引导条仍提及「系统默认目录 / `default-bsim-workspace`」黑话。

## 可观察断言

- 入口: 打开 `dsh --profile bizsim` 空白首屏（零案件 / 已有案件 / `default-workspace`）与左侧 `Cases` 空态，以及 `390×820` 窄屏与无 UI 挂接的语言切换场景
- 看到:
  1. `enhancements` 在无 UI 下仍将切换后的 `locale` 同步至 `runs/_run-settings.json`；空白会话隐藏 `SettingsEntry` 并在 `QuickstartDock` 展示期互斥隐藏 `ImportFolderEntry`；
  2. `QuickstartDock` 在 `conversation.input.dock` 呈现 **UX v7 方案 A（幕僚三路微卡）**：提交计划书/资料包（主卡）、只有一个商业想法（写 3 问草稿）、1 分钟看完整示例（`setDraft + submit()`，被 `composerBlock` 拦截时安全退让），零案件时不显示成品简报断链；
  3. `conversation.hero.options` 右对齐入口在已有案件时显示「历史案件 (N) ↗」，零案件时显示低调「推演节奏」设置入口；
  4. `default-workspace` 引导条与 `Cases` 空态去黑话（「还没有商业推演案件」/「开启第一次商业推演」，将「选择本地项目目录」收进次级 `<details>` 折叠）
- 反例: 删除三路微卡、取消无 UI 语言同步、同时显示双资料文件夹按钮、或在零案件空白首屏渲染成品简报断链按钮，契约测试立即红灯失败

## What Changes

- Decouple headless `syncSettingsLocale` subscription into `enhancements.mjs` and hide `SettingsEntry` when `session.blank === true`.
- Mutually hide `ImportFolderEntry` while `QuickstartDock` empty-session guide is visible so only one folder import CTA appears at once.
- Land **UX v7 Variant A** in `QuickstartDock` (`conversation.input.dock` 3 accessible micro-cards incl. 1-click live demo `setDraft + submit()` with `composerBlock` fallback, no 45-char prose box, no 0-case dead link) and `HeroOptionsEntry` in `conversation.hero.options` (cases count shortcut or quiet pace trigger).
- Calm the `default-workspace` banner copy without `default-bsim-workspace` jargon, rewrite `Cases` empty state into commercial language with primary simulation launch + secondary `<details>` folder picker, and add `--dsw-*` responsive styles (`<=520px` 44px stack).
- 明确不做：不改动 `vendor/dsh/`（`R-001`），不用 `createPortal`/`MutationObserver`（`R-040`），不接管 `conversation.composer` overlay 或自建表单（`R-038`/`R-039`），不写死十六进制颜色或字典外 CJK 字面量（`R-042`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: decouple headless locale sync from `SettingsEntry` and hide blank-session toolbar clutter, upgrade `QuickstartDock` + `conversation.hero.options` to UX v7 Variant A (3 micro-cards + 1-click demo + 0-case link hygiene + calm `default-workspace` banner), and de-workspace the `Cases` empty state with folded local-directory selection.

## Impact

- Owner files: `packages/bizsim-pack/src/client/registration.mjs`, `enhancements.mjs`, `shell.mjs`, `dictionaries-zh-intake.mjs`, `dictionaries-en-intake.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `surfaces/quickstart.mjs`, `surfaces/intake-actions.mjs`, `surfaces/settings.mjs`, `surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`, client contract suites, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
- Compatibility: backward-compatible across active non-blank sessions (`SettingsEntry` remains visible), custom `defaultWorkspaceName` configs, bilingual `zh`/`en` toggles, and `390×820` / `1280×800` viewports.
- Acceptance: `cockpit-settings-client.spec.mjs`, `cockpit-intake-concierge.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `cockpit-cases-client.spec.mjs`, `cockpit-client.spec.mjs`, `dsh-plugin-lifecycle.spec.mjs`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:coverage`, `pnpm openspec:check`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-06-entry-ux-and-zero-workspace-friction`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: 平台组合与托管空间宿主行为（`1/2`）与首屏客户端体验打磨（`2/2`，`cockpit/ui`）分属独立能力域，拆分满足 `R-049`。
- not_split_because: 无 UI 语言同步、空白工具栏收敛、UX v7 方案 A 首屏微卡、`conversation.hero.options`、去黑话 `default-workspace` 引导与 `Cases` 空态重塑同属 `cockpit/ui` 单一首屏体验闭环，整体构建 `client.js` 与 `test:client:whole` 验证最原子可靠。
- landing_order: 1. entry-de-ide-and-managed-workspace -> 2. entry-concierge-polish

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- seam: ui
- bounded question: How does BizSim polish the blank Lead hero, `conversation.hero.options`, blank toolbar chrome, headless locale sync, and `Cases` empty state into UX v7 Variant A cleanly over DSH slots within `<=400`-line modules?
- adjacent contracts: `platform/host-boundary` (`1/2` `BizSim` workspace naming and `_run-settings.json` locale consumption at H0)
- evidence seam: real `dsh` client `SlotRegistry` / `TestClient` + `SessionInputShell` + built `client.js` 390px/1280px Playwright DOM replay
- not in scope: platform `cordis.patch.yml` (`1/2`), `vendor/dsh` Tier 3 host asks
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- discovery entry: `packages/bizsim-pack/src/client/registration.mjs`
- earliest capture layer: `tests/contracts/cockpit-intake-concierge.spec.mjs` + `tests/contracts/cockpit-settings-client.spec.mjs` + `tests/contracts/cockpit-cases-client.spec.mjs`
