---
status: 已修
opened: 2026-11-22
severity: P2
fix: retired-entry-carrier-guard
review: agent
reviewed: 2026-11-22
reviewer: subagent:69b99ddb-9746-4093-9739-1d48136eeacd
review_note: backlog:prove-red BUG-196-retired-entry-sweep-leftovers RED then GREEN; REVIEW PASS (subagent 69b99ddb): the spec Purpose names the four live tabs, the module table names the Cases page, and the guard derives the labels from the dictionary and the carriers from git ls-files (history, ledger, specs' negative rule, changelog, three asserting files excluded). Review findings addressed after PASS: all four labels scoped to the Purpose, specs scanned outside the one-entry requirement, probe exclusion recorded.
---

# BUG-196: The retired New simulation entry still lives in the cockpit spec Purpose and the client README module row

## 症状

`retired-entry-sweep` 已把右侧栏 tab 列表改成 `BizSim Cockpit / Cases / Process / Run
settings`，但同一个“已退役入口”的事实还有两个 live carrier 没扫到：

1. `openspec/specs/cockpit/spec.md` 的 **Purpose** 段落仍是：

   ```text
   Define the read-only cockpit: one host run projection, four right-sidebar tabs
   (`BizSim Cockpit`, `Cases`, `Process`, and `新建推演`), and one Decision view,
   with no browser filesystem scan and no write path.
   ```

   同一文件后面的 requirement 已写 `Run settings`，并且有 “SHALL NOT register a
   `新建推演` form page”。Purpose 与 requirement 互相矛盾。

2. `packages/bizsim-pack/src/client/README.md` 的模块表仍写：

   ```text
   | `surfaces/cases.mjs` | the Cases page and the create form |
   ```

   `surfaces/cases.mjs` 已没有 `NewCaseForm`/`NewCaseTab`；`docs/design/40-cockpit.md`
   已正确写 “it renders no create form”。README 还在描述一个已删除的 form。

真实页面 guide（J1）只有四个 live tab，没有 `新建推演`。所以这是**合同/README 仍停在
退役前**，不是运行时入口回来了；但后续 agent 若按 Purpose/module 表补“第四个 tab”或
“create form”，会把刚删掉的入口重新加回来。

## 根因

触发：`retired-entry-sweep` 按“live carrier”清单扫了 tab 列表、README 顶部、install
manual、dictionary、probe，但漏了 spec 的 **Purpose** 段落和 client README 的**模块表行**。
机制：这份事实仍是多副本：live registration、spec Purpose、spec requirement、client
README 顶部、client README 模块表、design doc、install manual、dictionary、probe。
sweep 只覆盖了其中一部分。`tests/contracts/cockpit-client.spec.mjs` 的
`the retired entry has no live carrier` 扫描的路径集合没有包含
`openspec/specs/cockpit/spec.md`（Purpose）和 client README 的模块表，所以没红。
owner：`openspec/specs/cockpit/spec.md`（Purpose）、`packages/bizsim-pack/src/client/README.md`
（模块表）；根因是 sweep 的 carrier 清单不完整。
boundary：live tab 集合不变（Cockpit/Cases/Process/Run settings）；`POST /bizsim/cases/new`
仍保留给 CLI/tests；design doc 的 “no create form” 不变；历史归档文本不要求改。
证伪：若 Purpose 的 tab 列表与 requirement 一致，且 README 模块表不再提 create form，
本判断不成立。

## 复现

```sh
sed -n 4,8p openspec/specs/cockpit/spec.md
grep -n "surfaces/cases.mjs" packages/bizsim-pack/src/client/README.md
grep -n "NewCaseForm\|NewCaseTab" packages/bizsim-pack/src/client/surfaces/cases.mjs
```

Observed：Purpose 含 `新建推演`；README 模块表含 “the create form”；`surfaces/cases.mjs`
无 `NewCaseForm`/`NewCaseTab`。
Expected：Purpose 写四个 live tab（含 `Run settings`）；README 模块表不描述 create form。

页面入口：`node probes/e2e/journey.mjs --only J1`，guide 无 `新建推演`。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 的 `the retired entry has no live carrier` 用一份
手写路径清单扫 `新建推演/New simulation`，没有扫 `openspec/specs/cockpit/spec.md` 的
Purpose，也没有对 client README 模块表做“create form”断言；`readme-facts` 只钉了别的句子。
检查面停在“dictionary/README 顶部/live registration”，没有覆盖 contract Purpose 和模块表。

## 修复编组

- 编组: solo
- 共同契约: the live tab set and the retired entry are one fact; every live carrier, including the spec Purpose and the module table, must derive from it.
- 同组: —
- 不并组: BUG-190 (the original drift) is archived; this is the missed-carrier sibling after the sweep.

## 修好判据

- 永久回归: `tests/lib/cockpit/retired-entry-carrier.e2e.mjs` :: `the retired entry has no live carrier`
  的手写路径清单换成 tracked-tree 派生扫描（`git ls-files` 命中 `新建推演`/`New simulation`，
  排除 `_backlog/**`、`openspec/changes/archive/**`、`docs/decisions.md` 与 guard 自身）；
  同时断言 `openspec/specs/cockpit/spec.md` 的 Purpose、client README 模块表与 live
  registration 的四个 tab 一致，并删除/改写 “the create form” 行。
- boundary: live tab 集合、one entry 行为、`POST /bizsim/cases/new` 路由、历史归档不变。

## 红绿证据

- 先红: `5e0ee46d` 的 `node --test --test-name-pattern="the retired entry has no live carrier" tests/contracts/cockpit-client.spec.mjs`：
  `retired entry in live carriers: openspec/specs/cockpit/spec.md`（Purpose 仍列退役 tab；模块表另由
  `the module table describes a create form` 覆盖）。
- 后绿: 同一用例 PASS；`cockpit-client` 46/46；`pnpm verify` 21 gates PASS；`pnpm test` 全 lane PASS（重切后）。
- 变异: `pnpm backlog:prove-red BUG-196-retired-entry-sweep-leftovers` 在下面的反向补丁上 RED
  （`not ok 1 - the retired entry has no live carrier`），HEAD 上 GREEN。
- 反向补丁（Purpose 的 tab 列表 + client README 模块行）：

```diff
diff --git a/openspec/specs/cockpit/spec.md b/openspec/specs/cockpit/spec.md
index fb6e9003..e3db5830 100644
--- a/openspec/specs/cockpit/spec.md
+++ b/openspec/specs/cockpit/spec.md
@@ -5,3 +5,3 @@
 Define the read-only cockpit: one host run projection, four right-sidebar tabs
-(`BizSim Cockpit`, `Cases`, `Process`, and `Run settings`), and one Decision view,
+(`BizSim Cockpit`, `Cases`, `Process`, and `新建推演`), and one Decision view,
 with no browser filesystem scan and no write path.
diff --git a/packages/bizsim-pack/src/client/README.md b/packages/bizsim-pack/src/client/README.md
index c0b3c982..5709c820 100644
--- a/packages/bizsim-pack/src/client/README.md
+++ b/packages/bizsim-pack/src/client/README.md
@@ -31,3 +31,3 @@ document in the reading column. Every title comes from the `bizsim` dictionary
 | `surfaces/brief.mjs` | Brief and Decision documents |
-| `surfaces/cases.mjs` | the Cases page |
+| `surfaces/cases.mjs` | the Cases page and the create form |
 | `surfaces/actions.mjs` | open/choose/create entry actions |
```

## 修复关联

- 合同: `openspec/specs/cockpit/spec.md`（Purpose 改为四项 live tab；requirement “The client offers
  one entry” 经 change 加 carrier 场景）
- README: `packages/bizsim-pack/src/client/README.md`（`surfaces/cases.mjs` = the Cases page）
- 派生 guard: `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`（`git ls-files` 全树扫描，排除
  `_backlog/`、`openspec/changes/`、`docs/decisions.md`、`CHANGELOG.md` 与三个断言文件
  （本 suite、`cockpit-client.spec.mjs` 的 documented-tabs 用例、`probes/e2e/journey.mjs`）；
  specs 单独扫描，只允许 one-entry requirement 的否定句引用；tab label 从字典派生；
  Purpose 单独断言四项 live tab）
- change: `retired-entry-carrier-guard`
- 已正确的对照: `docs/design/40-cockpit.md`、`packages/bizsim-pack/src/client/surfaces/cases.mjs`
- 本地证据: `runtime/e2e/journey2/J1-boot-and-tabs.png`（gitignored）
