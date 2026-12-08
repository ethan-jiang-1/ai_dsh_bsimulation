---
status: 已修
opened: 2026-11-30
severity: P1
fix: pack-hides-tab-chrome
review: agent
reviewed: 2026-11-30
reviewer: subagent:4cd31adc-e7d5-4f42-ba1f-ad1bac524dd5
review_note: backlog:prove-red: RED (not ok 1 - the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it) then GREEN (same case passes). APPROVE by subagent:4cd31adc; 3 nits fixed pre-archive (tasks ticked, design note owned, dev doc re-enable sentence).
---

# BUG-324: the business tab bar still shows the host Trajectory ledger

## 症状

### 现场

- **时间**：2026-11-30 19:47–20:00（Asia/Shanghai），一场真实的商业推演评估正在进行。
- **环境**：仓库自带的 dev GUI —— `http://127.0.0.1:3132/?token=…`，`DSH_HOME=runtime/harness-home`，
  profile `bizsim`（`@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app` + `dsh-bizsim-pack@0.5.6` `link:`），
  会话 `session-196d17c9-…`，workspace
  `~/Documents/deepseek-harness/default-bsim-workspace`。
- **用户动作**：在 Cases 里开一个新会话，把一份 BP 的 `INPUTS.md` 和一句"来评估一下这个"发进来，
  期望拿到一份董事会能看的评估。
- **屏幕**：会话页标题行是 `BizSim Lead`，下面三个标签 **对话 / 轨迹 / 决策**。用户点中间那个，
  看到的是 turn/step 事件账本、每条工具调用的记录、token 与耗时。用户的原话：
  "界面上的轨迹……是面向程序员的 DSH harness 轨迹，对商业人员没有任何用处，你把它要替掉。"
- **用户实际需要的**：这个案子现在推进到哪一步、basis/red team/panel 各自什么结论、还缺什么、
  下一步要他做什么决定 —— 那是 `决策` 与右栏 Cockpit 的职责；`轨迹` 是同一件事的工程师视角，
  对董事会读者不可读。

### 契约 vs 实际

期望：产品的自有组合不展示宿主 Trajectory 标签。0.3.x 的契约原文在
`openspec/changes/archive/2026-11-02-pack-hide-trajectory/specs/deployment/spec.md`：
"A dedicated profile hides the host Trajectory tab … `bsim setup` SHALL … write
`- id: ui-trajectory` with `disabled: true` into the profile patch"；提交 `2daf8eef`
的设计理由是 "The host's Trajectory tab is a debugging ledger; the product's own
profile does not show it."

实际：包层只隐藏了四个同类 chrome 行 —— `packages/bizsim-pack/cordis.patch.yml` 里
`ui-plugin-manager`、`ui-schedule`、`entry-customization`、`ui-sidebar-terminal` 都是
`disabled: true`（注释 "Hide non-BizSim Web UI chrome rows"），**独独没有 `ui-trajectory`**；
dev profile `runtime/harness-home/profiles/bizsim/cordis.patch.yml` 也不带该行。0.4.0 的
`c3896ef0`（"bsim setup records an installed deployment … no profile writes"）把
"setup 往 profile 写行"整体撤掉，这一行没有挪进包层，于是标签页默认可见。
`docs/distribution/standalone.md` 现在把它称作 "user setting"，但业务读者从未做过这个选择。

## 根因

已定性（三处独立佐证）。隐藏行的 owner 从"每个 profile 的 setup 行"（0.3.x）迁到
"包层 `cordis.patch.yml`"（0.4.0+，`c3896ef0` 把 setup 的 profile 写入整体撤掉）时，
`ui-trajectory` 没有被带过去：包层只隐藏了四个同类 chrome 行（`ui-plugin-manager`、
`ui-schedule`、`entry-customization`、`ui-sidebar-terminal`），注释 "Hide non-BizSim Web UI
chrome rows" 枚举的正是这一类，Trajectory 属同一类却不在枚举里。佐证：
(1) `packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs` 的 `legacyRows` 仍在按
0.3.x 原文删除 `ui-trajectory` 行——残留的旧契约证明这行曾由产品写入；
(2) 归档契约 `openspec/changes/archive/2026-11-02-pack-hide-trajectory/specs/deployment/spec.md`
明文 "A dedicated profile hides the host Trajectory tab"，设计理由 "The host's Trajectory
tab is a debugging ledger; the product's own profile does not show it"；
(3) 当前 `openspec/specs/platform/deployment/spec.md`（5 域 rebaseline 后）不再含该条款，
`tests/contracts/dsh-bundle-composition.spec.mjs` 的断言又是从 patch 抄的清单——缺一行不会红。
契约在 rebaseline 中丢失且无第二条防线，标签页因此默认可见。

boundary：宿主标签本身必须仍然可装（用户 profile patch 写 `- id: ui-trajectory` +
`disabled: false` 能重新打开；`profile: web` 的录制回合不受影响）；`ui-conversation`、
`决策` 与右栏必须照常渲染；聊天/会话流不得因此变化。

证伪：若在包层禁用该行后组合出的 profile 仍显示标签，或用户 patch 无法重新打开，则上述迁移机制不成立。

## 复现

1. `bash tools/dev/gui.sh --json`（dev home、profile `bizsim`），打开返回的 URL。
2. 打开任一会话（或用 Cases 的 "New session" 新建），读标签栏：`对话 轨迹 决策`。
3. 点 `轨迹`：出现 turn/step 账本、工具记录、token 用量与 timing 概览。
4. 源码侧同一条事实：
   `grep -n "ui-" packages/bizsim-pack/cordis.patch.yml` → 只有四行；
   `grep -rn "ui-trajectory" packages/bizsim-pack/scripts` → 只命中 uninstall 的 legacy 表。

不需要改任何文件，组合本身就是入口。

## 本该红的检查

`tests/contracts/dsh-bundle-composition.spec.mjs` 的
`expectedDisabledChrome = ['ui-plugin-manager','ui-schedule','entry-customization','ui-sidebar-terminal']`
是从 patch 抄下来的清单，缺一行不会红 —— 断言在验证"写了的都在"，而不是"这一类行必须全被隐藏"
（断言类型太弱）。同时，0.3.x 那条 requirement 在 2026-11-30 的 5 域 rebaseline 之后已不在
`openspec/specs/platform/deployment/spec.md` 里，没有第二条面会红。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-328 属同一受众但不同面（对话流里的工程动作卡，不是标签栏）。

## 修好判据

- 永久回归: `tests/contracts/dsh-bundle-composition.spec.mjs` :: the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it
- boundary: `ui-conversation`、`决策`、`ui-sidebar-right`、`ui-workspace` 保持启用；`profile: web` 的录制回合快照不受影响；用户 profile patch 写 `- id: ui-trajectory` + `disabled: false` 能恢复标签；`bsim uninstall --legacy-rows` 仍幂等删除 0.3.x 遗留行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern "the composed BizSim profile hides every non-business chrome row" tests/contracts/dsh-bundle-composition.spec.mjs`（实现前）→ `not ok 1 - the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it`，证据 `chrome row "ui-trajectory" must be disabled by bizsim-pack`（expected true）——失败因断言观察契约（组合结果里该行未禁用），非 fixture 崩溃。
- 后绿: 实现后同套件 3/3 绿；`pnpm test:spec`（102 files）全绿；`pnpm surface:record` 实跑证实 `snapshots/surface/assembled.json` 无 diff（bundle 层行不在 preset 上下文成本的记账范围），profile smoke PASS（6 rows identity stable）、shared smoke PASS、standalone smoke PASS；`pnpm verify`（含 pack-install）与 `pnpm test` 全绿（artifact 重切后）。
- 变异: `pnpm backlog:prove-red BUG-324-trajectory-tab-in-business-ui`（反向补丁见下——把包层该行删回去后永久回归必须红）

```diff
diff --git b/packages/bizsim-pack/cordis.patch.yml a/packages/bizsim-pack/cordis.patch.yml
index a51c2ece..f86a160b 100644
--- b/packages/bizsim-pack/cordis.patch.yml
+++ a/packages/bizsim-pack/cordis.patch.yml
@@ -24,10 +24,9 @@
     preference: zh
 
 # Hide non-BizSim Web UI chrome rows (Plugins, Automations, More/More tools,
-# New Terminal, and the host Trajectory ledger — a debugging view, not a
-# business surface) on startup without touching any host agent tool or CLI
-# path. A user profile patch (`<profile>/cordis.patch.yml`) can set
-# `disabled: false` on any row to re-enable it.
+# New Terminal) on startup without touching any host agent tool or CLI path.
+# A user profile patch (`<profile>/cordis.patch.yml`) can set `disabled: false`
+# on any row to re-enable it.
 - id: ui-plugin-manager
   disabled: true
 - id: ui-schedule
@@ -36,5 +35,3 @@
   disabled: true
 - id: ui-sidebar-terminal
   disabled: true
-- id: ui-trajectory
-  disabled: true
```

## 修复关联

- fix: `pack-hides-tab-chrome`
- 系统路径: `packages/bizsim-pack/cordis.patch.yml`（chrome 隐藏块新增 `ui-trajectory` 行 + 注释补全类枚举）；恢复的契约 `openspec/changes/archive/2026-11-30-pack-hides-tab-chrome/specs/platform/deployment/spec.md`（ADDED "The pack bundle patch hides host-only tab chrome"，owner = 包层）
- 同类扫过: 组合结果里全部 `ui-*`/`entry-*` 行扫过——其余 host 行均为功能面（设置、附件、问答、审批等），不属于 tab chrome 类；`uninstall.mjs` 的 `legacyRows` 已按 0.3.x 原文幂等删除该行（既有测试覆盖，不动）；dev profile（`runtime/harness-home`）属本地运行态，随下一次 pack 安装/组合自动获得该行，不逐 profile 手补（那正是被废止的 per-entry 义务）。
