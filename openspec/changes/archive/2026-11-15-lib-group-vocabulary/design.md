# Design

## Context

`src/README.md` 是 `src` 唯一被守卫的模块地图，但守卫只要求“提到过”
（`doc-structure.spec.mjs:97`，一维）。`tests/lib` 的 7 个组名是自己发明的，
17/64 个套件证明的模块不在它所在的目录里。研究结论与测量在
`_backlog/research/2026-11-15-subdir-vocabulary/`：源码 `lib` 的 import 图是一个
51 点连通块（平均闭包 9.33/11.25），只有 `gates/` 的成员共享一个契约；给 `src/lib`
建目录的代价约是改组测试的 1.9 倍，且收益与这张表重复。

**前置文档编辑**：`src/README.md` 的分组表在 change 打开前单独落了一版
（commit `bdaa2c7`：6 行、补 `posture`/`run-settings`、`navigation` 并入 `run`）。
原因是 `skip_specs: true` 在机械上禁止任何 `packages/bizsim-pack/src/` 路径出现在
change 的 diff 或声明里；而这张表是文档、不是 runtime。change 打开后，守卫才把
这版表钉死。

## Goals / Non-Goals

**Goals**

- 一条断言同时读两处：`src/README` 的 6 行与 `tests/lib` 的目录集合，六个名字逐一同名。
- 每个平铺 `src/lib` 模块恰好出现在一行；`gates` 行按 `gates/*.mjs` 通配。
- `tests/lib` 只剩六个组目录 + 两个声明过的 carrier；17 个错放套件归位，`core/` 消失。
- 套件名、lane 后缀、断言内容不变：这是搬家，不是改写。

**Non-Goals**

- 不给 `src/lib` 建目录（B 方案）；触发条件写在原文研究页，落地后由本 design 继承。
- 不动 `tests/checks` 家族、`tests/contracts` 解散（旧卡 `test-tree-carrier-migration` 阶段 1/2）。
- 不改任何 `packages/bizsim-pack/**/*.mjs`。

## Decisions

**D1 地址由“表 + 一条双向断言”承担，不由源码目录承担。**
目录是第二张地图，同样会漂（漂移实测 13/20）；而守卫必须存在才能判断“这个文件属于
哪一组”，所以让表成为守卫。表可按 subject 搜索，目录不能。

**D2 测试目录是浏览分区，不是 seam。**
64 个套件平铺不可读，因此分区；分区的名字只能借源码的词汇。`host/` `cockpit/` 是
`src/` 的 carrier 目录，暂时留在 `tests/lib` 下，由守卫显式放行，等旧卡阶段 2 把它们
升到 `tests/` 顶层。

**D3 `gates` 行用通配。**
17 个 gate 各自成文件、共享一个契约，逐文件列名只会制造 17 行噪声；断言目录非空即可。

**D4 `run-settings` 归 `run`，不归 `cockpit`。**
它拥有 `runs/_run-settings.json` 的数据模型（`src/README` 的入口表也这么写），页面只是
它的消费者。代价是 `tests/lib/cockpit/` 4 个、`run/` 19 个。

**D5 `tests/hitl/` 提前落地。**
`state/hitl` 与 `evidence/egress` 证明的是 `src/hitl` 的两个模块，留在 `run/` 或
`evidence/` 都是错放；这是旧卡阶段 2 的一小块，旧卡 AC3 本来就要求它存在。

## Alternatives

**A′ 只改名不加守卫** —— 树搬对了，但下一个人可以再挪回去而没人知道；本 change 的
可观察断言正是那条会红的检查，丢掉它等于丢掉验收。否。

**B 给 `src/lib` 建六个目录，测试再镜像** —— 与 DSH 先例一致，但：294 行 import、
51 行 coverage ledger、21 处内联路径、一条守卫重写；收益是浏览，而浏览已由表提供，
且守卫仍然要写。实测约 1.9 倍代价（不是数量级）。触发条件：`src/lib` > 45 模块、
某组出现共享 interface、某组出现第二个消费者。否，留作后续。

**C `tests/lib` 平铺（旧研究 A）** —— 37 个残余套件平铺回根，浏览性换平面。否。

**D 只改守卫不改树** —— 断言会红，且 17 个错放仍在。否。

## Risks / Trade-offs

- **两个名字源**：`src/README` 与 `tests/lib` 必须同时改，否则守卫红。这是有意的——
  红就是这次要买的东西。
- **大范围路径改动**：158 处文档内联路径与 `spec-trace` 的 proof 路径。`docs-links`
  与 `spec-trace.spec.mjs` 会逐条报红，机械可验证。
- **旧卡交错**：旧卡阶段 2 会把 `host/` `cockpit/` 移出 `tests/lib`，届时本卡的守卫要
  把 carrier 放行项删掉；已在两卡注明。
- **`tests/lib/README` 是第二张表**：它列 suite → 组的映射，`doc-structure` 已有双向
  断言；本卡只换组名，不新增表。

## Migration Plan

1. **A 收紧守卫**：改 `doc-structure` 的 src map 断言与 `tests/lib` 目录断言；先红
   （`state`/`core` 还在、目录集合对不上），红输出记入 Delivery Record。
2. **B 搬迁**：`git mv` 17 个文件；`state/` → `run/`；建 `method/` `delivery/`
   `tests/hitl/`；删 `core/`；`env` 进 `tests/cli`（import 深度 3→2，需改一处）。
3. **C 跟随**：`tests/lib/README`（6 行）、`tests/README`（目录表与 Find the suite）、
   `docs/spec-trace.md`、`package.json` 的 7 条显式路径、`spec-trace.spec.mjs` 的
   internal-unit 围栏（`tests/lib/core/` 已不存在，改为新的内部目录）。
4. 回滚：单分支内的纯移动；`git revert` 一次提交即可，无数据迁移。
