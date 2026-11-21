---
status: 已修
opened: 2026-11-21
severity: P2
fix: retired-entry-sweep
review: agent
reviewed: 2026-11-22
reviewer: agent
review_note: carried by retired-entry-sweep; backlog:prove-red BUG-188-no-case-hint-retired-entry RED (not ok 1 - the no-case hint names the live entry) then GREEN; cockpit-client 44/44
---

# BUG-188: The no-case hint names the retired New simulation entry and the English 'Cases' in the Chinese UI

## 症状

一个没有绑定案件的会话，Brief 空态的第二行文案是：

```text
从 Cases 打开一个，或新建推演；这里会显示它的决策简报
```

两个问题：

1. `新建推演` 已经不是可达入口。`openspec/specs/cockpit/spec.md` 的
   “The client offers one entry: a new session plus a pasted BP” 要求
   `SHALL NOT register a 新建推演 form page`；当前右侧栏的 guide 只有
   `BizSim Cockpit / 推演设置 / 案件 / 推演过程`。把用户指向一个不存在的 tab，
   是死路。
2. 中文 UI 里用了英文 `Cases`，而同一标签的中文名是 `案件`；这违反
   “Every cockpit string is bilingual and key-complete” 和
   “never render a literal” 的单一词典约束。

同一空态附近，`cases.entryHint` 已经写的是正确的入口：
`开始一个新推演：新会话 → 贴 BP`；`brief.noCaseHint` 没有跟着改。

## 根因

触发：会话没有 bound run，Brief 渲染 `brief.noCase` / `brief.noCaseHint`。
机制：`packages/bizsim-pack/src/client/dictionaries-zh.mjs` 的
`brief.noCaseHint` 仍是 retired-entry 时代的文案（`从 Cases 打开一个，或新建推演`），
而 `cases.entryHint` 在 `new-simulation-entry` 收口时改成了“新会话 → 贴 BP”。
两个消费者描述同一个入口，却没有共享一份文案/事实；英文词典
（`dictionaries-en.mjs`）对应行仍是 `Open one from Cases, or start a new simulation`，
同样指向已退役的入口。
owner：`packages/bizsim-pack/src/client/dictionaries-zh.mjs` /
`dictionaries-en.mjs` 的 `brief.noCaseHint`（以及相邻的 `brief.noCase` 指引）。
boundary：`cases.entryHint` 的“新会话 → 贴 BP”保持不变；真正的 no-case 错误/空态
仍显示；英文 UI 用 `Cases` 作为页面名是合法的，中文 UI 不得混用英文页面名。
证伪：若中文空态不再出现 `新建推演`/`Cases`，或出现的是当前可达入口，本判断不成立。

## 复现

页面入口：在一个没有 bound run 的会话打开 `BizSim Cockpit`。可以：

1. 用 `node probes/e2e/journey.mjs --only J12` 复现新会话（注意 BUG-185 会先让
   新会话继承上一个案件，当前会先红在“no-case state”；本卡的症状在修复 BUG-185
   后可见）；
2. 或者在一个没有 run 的 workspace 新建会话，打开 Cockpit，读
   `[data-bizsim-shell="cockpit"]` 的 `innerText`。

期望文案：`从 案件 打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报`
（具体措辞由 owner 定，但不得指向 `新建推演`，不得在中文里用 `Cases`）。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 检查 key parity 和 CJK 字面量，但不检查
“文案指向的入口是否仍然存在”；`client-modules.spec.mjs` 也不跑真实页面空态。
`new-simulation-entry` 收口时改了 `cases.entryHint`，没有同步 `brief.noCaseHint`；
同一个入口的两份文案没有单一 owner。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-190 — the one live entry and the registered tab set are one fact; the no-case hint must name the live entry in the active locale.
- 同组: BUG-190-new-simulation-contract-drift
- 不并组: BUG-185（session binding）、BUG-186/187（read model）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the no-case hint names the live entry`
  （扫 zh/en 两份 `brief.noCaseHint`，不得出现 `新建推演`/`New simulation` 作为入口，
  中文不得出现裸 `Cases`；并断言 `cases.entryHint` 仍是“新会话 → 贴 BP”）；同时保持 key parity。
- 页面: J12 的空态观察暂未复采集（需要 dev GUI，且当前被 BUG-185 遮挡）；原 J12 截图是修复前症状观察。

## 红绿证据

- 先红: `3e128e0` 的 `node --test --test-name-pattern="the no-case hint names the live entry" tests/contracts/cockpit-client.spec.mjs`：`the zh hint names the retired entry`。
- 后绿: 同一 case 1/1；`cockpit-client` 44/44；zh hint 指向 `案件` + 新会话 + 贴 BP，en hint 指向 `Cases` + new session + paste the BP。
- 变异: `pnpm backlog:prove-red BUG-188-no-case-hint-retired-entry`: `RED (not ok 1 - the no-case hint names the live entry)` then `GREEN (tests/contracts/cockpit-client.spec.mjs :: ...)`。

```diff
diff --git a/packages/bizsim-pack/src/client/dictionaries-zh.mjs b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
index 8a01317..9e02674 100644
--- a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -9,7 +9,7 @@ export var ZH = {
       'brief.loading': '正在读取案件…',
       'brief.error': '暂时读不到这个案件，请稍后重试',
       'brief.noCase': '这个会话还没有打开案件',
-      'brief.noCaseHint': '从 案件 打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报',
+      'brief.noCaseHint': '从 Cases 打开一个，或新建推演；这里会显示它的决策简报',
       'brief.runSet': '这个工作区是 runs 目录本身，不是项目目录',
       'brief.runSetHint': '请打开它的上一级项目目录；案件都在那里',
       'brief.degraded': '部分文件读取失败，显示的是降级视图',
```

## 修复关联

- owner: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`dictionaries-en.mjs`（`brief.noCaseHint`）
- 相邻消费者: `packages/bizsim-pack/src/client/surfaces/brief.mjs`（no-case 分支）、
  `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`cases.entryHint`）
- 关联 spec: `openspec/specs/cockpit/spec.md` “The client offers one entry”、
  “Every cockpit string is bilingual and key-complete”
- 本地证据（修复前症状观察，不是修复证据）: `runtime/e2e/journey/J12-no-case-session.png`（当前被 BUG-185 遮挡）
