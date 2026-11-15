# Proposal: lib-group-vocabulary

## Why

`packages/bizsim-pack/src/README.md` is the only map of the pack's 36 flat `lib`
modules, and its guard only asked that each module be *mentioned* somewhere on
the page — so `posture` and `run-settings` sat in the page-head entry table and
never joined a group (34/36). On the test side the group names were invented
locally (`state`, `case`, `evidence`, `core`), and 17 of 64 `tests/lib` suites
prove a module their directory does not name; `core/` alone spans run, method,
delivery and cli.

A reader who starts from a module name reaches the map, then the test tree, then
has to guess which directory proves it. The two trees do not share one
vocabulary, and nothing goes red when they drift apart.

## 可观察断言

- 入口: `packages/bizsim-pack/src/README.md` 的 lib 分组表，然后 `tests/lib/`
- 看到: 六个组名（`run` `gates` `case` `delivery` `evidence` `method`）在两处同名；`tests/lib` 只有这六个目录加两个声明过的 carrier（`host` `cockpit`）。
- 反例: 从 `run` 行删掉 `posture.mjs`，或把 `run/` 里的 posture 套件挪进 `gates/`；`tests/contracts/doc-structure.spec.mjs` 必须变红。

## What Changes

- `doc-structure` 的 src map 断言从“提到过”改为“每个平铺 `lib` 模块恰好一行”；
  `gates` 行按 `gates/*.mjs` 通配、断言目录非空。
- 同一条契约再加一半：`tests/lib` 的目录集合 = 六个表行名 + 声明过的 carrier
  （`host` `cockpit`），六个名字逐一同名。
- `tests/lib` 重组：`core/` 解散（10 个套件分入 run 5 / method 3 / delivery 1 / cli 1），
  `state/` 改名 `run/`，`gates/{posture,present-receipt,publish}`、
  `evidence/research`、`cockpit/run-settings` 各归其组；`state/hitl` 与
  `evidence/egress` 进新的 `tests/hitl/`。
- 跟随更新：`docs/spec-trace.md` 的 proof 路径、`tests/README.md`、
  `tests/lib/README.md`、`package.json` 的显式测试路径。
- 明确不做：不给 `src/lib` 建目录（B 方案，触发条件写进 design）；不动
  `tests/checks` 家族与 `tests/contracts` 解散（旧卡阶段 1/2）；不改任何产品行为。

## Capabilities

### New Capabilities

- none: 测试布局与守卫，无产品行为（skip_specs）

### Modified Capabilities

- none: `skip_specs: true`；这是一次布局/工具链改动

## Impact

- Owner files: `tests/lib/`, `tests/hitl/`, `tests/cli/`,
  `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/spec-trace.spec.mjs`,
  `tests/README.md`, `docs/spec-trace.md`, `package.json`
- Compatibility: none; 套件名与 lane 后缀不变，只有目录变
- Acceptance: `pnpm test` 168 套件；`pnpm openspec:check`；`pnpm verify`；
  两条布局断言在挪错文件时变红、在正确树上变绿

## Decomposition

- source_issue: `2026-11-15-lib-group-vocabulary`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一条规则、一棵测试树、一条守卫共享同一组名字；拆开会让第一半
  落一条红不起来的断言，或让树先搬完而没有守卫。
- not_split_because: 守卫的红与搬迁后的绿必须同一次落地；A/B/C 是同一 change 的
  tasks，不切 capability。
- landing_order: A 收紧守卫 → B `tests/lib` 搬迁 → C 文档与路径

## Change Focus

- primary owner: tests/contracts/doc-structure.spec.mjs
- seam: config
- bounded question: 能不能用一条断言把“源码模块 → 组 → 测试目录”这条地址钉住，
  让二审不用同时读两棵树？
- adjacent contracts: `docs/spec-trace.md` proof 路径；`package.json` 的显式测试
  路径；`tests/lib/README.md` 的组表；`tests/contracts/spec-trace.spec.mjs` 的
  internal-unit 围栏
- evidence seam: L0 structure —— `doc-structure`、`pnpm test`、`pnpm openspec:check`
- not in scope: `src/lib` 目录；`tests/checks` 家族；`contracts` 解散；产品行为
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/lib/`
- discovery entry: `packages/bizsim-pack/src/README.md` 与 `tests/lib/README.md`
- earliest capture layer: the test directory tree
