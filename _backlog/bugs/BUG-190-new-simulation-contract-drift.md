---
status: 修就绪
opened: 2026-11-21
severity: P1
fix: retired-entry-sweep
---

# BUG-190: The client contract still names a retired New simulation tab and keeps its dead surface

## 症状

四处仍把 `新建推演` / `New simulation` 当成一个已注册的右侧栏 tab：

- `packages/bizsim-pack/src/client/README.md`：
  “registers four right-sidebar tab types — **New simulation**, **BizSim Cockpit**,
  **Cases**, and **Process**”；
- `docs/design/40-cockpit.md`：“**New simulation entry**: a fourth tab type
  (`新建推演`, order 39) opens a form … The same form is reachable from the Cases
  page header”；
- `openspec/specs/cockpit/spec.md` 的 “The client tab is read-only and
  session-local” 仍写 “SHALL register each BizSim sidebar tab (`BizSim Cockpit`,
  `Cases`, `Process`, `新建推演`)”，而同一文件的 “The client offers one entry”
  明确写 “SHALL NOT register a `新建推演` form page … The Cases empty state SHALL
  name the entry”；
- `packages/bizsim-pack/src/client/surfaces/cases.mjs` 仍导出 `NewCaseTab` /
  `NewCaseForm`，但 `registration.mjs` 从未注册 `NEW_ID`/`NEW_KIND`，也没有任何
  调用者渲染它们；真实 guide 只有 `BizSim Cockpit / 推演设置 / 案件 / 推演过程`。

J1 的真实页面证据：右侧栏 guide 里没有 `新建推演`；四个 tab 是 Cockpit、Cases、
Process、Run settings。也就是说，产品行为已经按“one entry”收口，但**合同、设计、
README 和死代码仍停在收口前**。后续 agent 若按 README/旧 spec 去补“第四个 tab”，
会把刚退役的入口又加回来。

## 根因

触发：`new-simulation-entry` 的后续收口（“one entry: a new session plus a pasted BP”）
退役了 `新建推演` 页面，但没有把同一个事实的其他消费者一起改掉。
机制：这份“客户端有哪些 tab”的事实至少有四个副本：`registration.mjs` 的 live
registrations、`client/README.md` 的列表、`docs/design/40-cockpit.md` 的设计段、
`openspec/specs/cockpit/spec.md` 的 requirement。收口只改了 live code 和后来的
“one entry” requirement，没有改前三个；`NewCaseTab` 作为死导出留在 `cases.mjs`，
`client-modules` 的 export guard 只校验导出形状，不校验是否被注册/调用。
owner：`packages/bizsim-pack/src/client/README.md`、`docs/design/40-cockpit.md`、
`openspec/specs/cockpit/spec.md`（tab 列表 requirement）与
`packages/bizsim-pack/src/client/surfaces/cases.mjs`（死 surface）。
boundary：`one entry` 的行为不变；`Cases` 空态继续指“新会话 → 贴 BP”；已注册的
Cockpit/Cases/Process/Settings 四个 tab 不变；`POST /bizsim/cases/new` 路由可保留
（spec 允许 CLI/tests 使用），但 UI 不暴露。
证伪：若 README/设计/spec 的 tab 列表都改成实际四个，且 `NewCaseTab` 不再作为
可达 surface 存在，本判断不成立。

## 复现

```sh
grep -n "New simulation\|新建推演" packages/bizsim-pack/src/client/README.md docs/design/40-cockpit.md openspec/specs/cockpit/spec.md
grep -n "NEW_ID\|NEW_KIND\|NewCaseTab" packages/bizsim-pack/src/client/registration.mjs packages/bizsim-pack/src/client/surfaces/cases.mjs
```

Observed：README/design/旧 spec 仍列为 tab；`registration.mjs` 无 `NEW_ID` 注册；
`NewCaseTab` 只在 `cases.mjs` 定义、无调用者。
Expected：一份 tab 列表，和 live registrations 一致；死 surface 删除或标为 retired。

页面入口：`node probes/e2e/journey.mjs --only J1`，guide 无 `新建推演`。

## 本该红的检查

`tests/contracts/readme-facts.spec.mjs` 只断言 README 含 “New simulation form writes
only through host routes”，不校验 README 的 tab 列表与 live 注册一致；
`tests/contracts/client-modules.spec.mjs` 校验导出形状，不校验导出是否被使用；
`docs-links` 只查链接，不查语义。没有一条检查把“tab 列表”当成单一事实。

## 修复编组

- 编组: cluster
- 共同契约: the one live entry and the registered sidebar tab set are one fact; no live carrier may name the retired `新建推演` entry, and a retired surface must not remain as a callable export.
- 同组: BUG-188-no-case-hint-retired-entry
- 不并组: BUG-185-new-session-inherits-case（session binding）、BUG-186/187（read model）不共享这条规则
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the documented sidebar tabs match the registered tabs`
  （从 live registrations 派生四个 tab，断言 client README / design 的列表一致；spec 的
  tab 列表由本 change 的 delta 修正，archive 时合并）。
- 死面守卫: `the retired new-simulation entry has no live carrier`（README/design/
  export-dist/probe/死导出）。
- boundary: `one entry` 行为、Cases 空态、四个现有 tab、`POST /bizsim/cases/new` 路由
  均不变。

## 红绿证据

（待修；本卡只登记，不修。）

## 修复关联

- 合同: `openspec/specs/cockpit/spec.md`（tab 列表 requirement）
- 设计: `docs/design/40-cockpit.md`
- README: `packages/bizsim-pack/src/client/README.md`
- 死代码: `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`NewCaseTab`/`NewCaseForm`）
- 注册: `packages/bizsim-pack/src/client/registration.mjs`
- 关联 change: `new-simulation-entry`（已归档）与“one entry”收口
- 本地证据: `runtime/e2e/journey/J1-boot-and-tabs.png`、`runtime/e2e/journey/report.json`（gitignored）
