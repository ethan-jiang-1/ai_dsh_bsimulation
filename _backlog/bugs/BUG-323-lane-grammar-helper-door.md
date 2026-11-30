---
status: 修就绪
opened: 2026-11-30
severity: P1
fix: lane-grammar-helper-door
---

# BUG-323: e2e lane grammar misses the shared replay driver's spawn door

## 症状

`node checks/test/run.mjs --lane e2e` 在任何用例执行前退出 2：

```text
test: the lane grammar is broken (a spec spawns, an e2e never spawns, or a checks suite has the wrong suffix):
  tests/evidence/recorded-turn-replay.e2e.mjs (does not spawn the product)
  tests/evidence/snapshot-scenarios.e2e.mjs (does not spawn the product)
```

契约：`checks/test/lanes.mjs` 的 e2e 车道声明 `describe: 'spawns the product'`，`spawnsProcess` 的文档是"reaches a child process, **directly or through a helper**"；`tests/checks/test/suite-discovery.test.mjs` 的 `every suite file lands in a lane, and no spec suite spawns` 断言 `laneViolations(ROOT)` 为空。两个文件都确实通过 `bootAndReplay()` 启动真 Host，行为符合车道，分类却被判为"不 spawn"。

## 根因

迁移把 `recorded-turn-replay.e2e.mjs` 里的 `spawn`/`spawnSync` 移进了共享驱动 `tests/helpers/snapshot-replay.mjs`，两个 e2e 改为 `import { bootAndReplay }`。车道文法判断"through a helper"靠的是静态门清单 `SPAWN_DOOR = /\b(bsim|initViaCli|advanceViaCli|seedReviewed)\s*\(/`；新驱动名不在清单里，于是两个套件正文都没有门调用，被判 `does not spawn the product`。新套件 `snapshot-scenarios.e2e.mjs` 从未直接写过 spawn，同样落空。

机制不是"测试写错"而是"门的注册表没随驱动抽取更新"：`misdeclaration` 只在文件正文上跑正则，不解析 import 图。boundary：直接 spawn 的 e2e（`tests/cli/*.e2e.mjs`）必须继续判 null；经已注册 helper（`bsim()`/`initViaCli()`）的套件必须继续判 null；spec 调用同一个门必须继续判违规；runner 的 `--lane` 选择不受影响。证伪：若把 `bootAndReplay` 加进清单后 `laneViolations(ROOT)` 仍非空，或 spec 调用它不再被判违规，则本根因不成立。

## 复现

```sh
node checks/test/run.mjs --lane e2e; echo "exit=$?"   # exit=2，输出即上方三行
node --test --test-name-pattern="every suite file lands in a lane" tests/checks/test/suite-discovery.test.mjs
```

后者在 HEAD 上 `not ok`，断言差异里出现两条 `reason: 'does not spawn the product'`。两条命令都只用仓内源码与 node，不依赖 `runtime/`、不依赖模型或浏览器。

## 本该红的检查

`tests/checks/test/suite-discovery.test.mjs` 的 live-tree 断言（checks 车道）本来就该红；runner 自己的文法检查更早退出 2。落地时只跑了 `verify:fast` 与三个单个 evidence 套件——`verify:fast` 不含任何 test 车道，单套件也不经过 `checks/test/run.mjs`——所以卡片 AC4 点名的 `spec + checks lane` 这一面从未被执行。这不是新面：检查存在且会红，是执行面漏跑。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: e2e 车道是"真启动产品"的证据，`SPAWN_DOOR` 必须覆盖所有把子进程拉进测试的共享 helper。
- 同组: none
- 不并组: none

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/checks/test/suite-discovery.test.mjs :: every suite file lands in a lane, and no spec suite spawns
- boundary: `tests/evidence/recorded-turn-replay.e2e.mjs` 与 `tests/evidence/snapshot-scenarios.e2e.mjs` 保持 e2e、经 `bootAndReplay()` 合法；`tests/cli/*.e2e.mjs` 的直接 spawn 保持合法；spec 车道里调用该门仍判 `calls bootAndReplay()`；`--lane e2e` 从退出 2 变为正常跑完。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
