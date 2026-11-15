---
status: 已结
opened: 2026-11-15
type: Task
review: agent
reviewed: 2026-11-15
reviewer: subagent:591b5bb6-71db-4657-a9ef-095e056cfef8
review_note: 独立复核 subagent 报 7 条缺陷，全部已改；最终 pnpm test 1286/1286、pnpm verify 19 gates。 AC1: tests/contracts/doc-structure.spec.mjs :: the lib map names every flat module in exactly one group AC2: tests/lib 8 dirs 61 suites + pnpm test 168 files AC3: tests/hitl/ 2 suites + tests/cli/env.spec.mjs + tests/lib/README.md 8 rows AC4: tests/contracts/doc-structure.spec.mjs :: lib vocabulary plus declared carriers AC5: pnpm test 1286 pass + pnpm verify 19 gates + docs/spec-trace.md AC6: git diff 18cd741 shows no packages/bizsim-pack/src/**/*.mjs
---

# Issue: 源码 lib 的分组表从「提到过」收紧为「恰好一行」，测试组沿用同一组名

## 问题与期望结果

源码 `lib` 的唯一地图只查“提到过”，测试树又发明了第四套词汇，于是“按名字找东西”两处都断：

- `doc-structure.spec.mjs:97` 已经要求每个 `src` 文件在 `src/README.md` 出现过，但它是一维的：
  出现即可，不要求在**分组表**里占一行。`posture`、`run-settings` 停在页首入口表，分组表实际
  只覆盖 34/36。
- 漂移可测：增删**平铺** `src/lib` 模块的 20 次提交里 13 次没改这张表；另 5 次只动 `gates/*`，
  表用通配覆盖，不算漂。
- `tests/lib` 的 7 个组里只有 `gates/` `host/` `cockpit/` 是源码目录；`state` `case` `evidence`
  `core` 不在源码里。按 static import（e2e 按 subject）归属，**17 个套件错放**：`gates/` 3 个、
  `evidence/` 2 个、`state/hitl`、`cockpit/run-settings`、`core/` 10 个；`core/` 横跨
  run / method / delivery / cli 四个组。

期望：给定一个模块名，一次查表就到组、到测试目录；组名在两棵树里同名；新模块或错放的套件
不遵守时门变红，而不是靠评审记得。

## 当前情况

- `src/lib` 36 个 `.mjs` 平铺 + `gates/` 17；依赖图是 51 点的一个连通块 + 2 个孤点，平均闭包
  9.33（36 个）／11.25（含 gates）；只有 `gates/` 的成员各自可独立调用且共享一个契约
  （`checkX(runDir)` + `check.mjs` 注册表）。
- `tests/lib` 64 个套件 / 7 组；**47 个与现目录一致，17 个错放**（逐条见研究页 §3）。
- 已有守卫：`doc-structure:97` 的一维 src map；`doc-structure:142` 钉死七组名并禁止平铺；
  `tests/lib/README.md`、`tests/README.md`、`src/README.md` 双向点名内联测试路径。
- 两条路的代价（研究页 §6）：A（本卡）≈ 196 个条目（38 行代码引用、158 处文档内联路径、2 张表）；
  B（给 `src/lib` 建目录）≈ 366（294 行 import、51 行 coverage ledger、21 处内联路径、1 条守卫重写）。
  约 1.9 倍，不是数量级；差别在种类与收益是否与表重复。
- 研究与论证：[_backlog/research/2026-11-15-subdir-vocabulary/](../../research/2026-11-15-subdir-vocabulary/README.md)
  （`subdir-vocabulary.md` 规则与目标树、`2026-11-15-subdir-audit.md` 测量）。
- 与旧卡关系：[2026-11-15-test-tree-carrier-migration](2026-11-15-test-tree-carrier-migration.md)
  的阶段 1（`tests/checks` 家族）与阶段 2（carrier 升格、`contracts` 解散）不受影响；**阶段 3、
  AC4、`landing_order` 已被标注为由本卡取代**。本卡**提前落阶段 2 的一小块**：`tests/hitl/`
  （两个 hitl 模块今天被劈在 `state/` 与 `evidence/`，没有别的正确去处）——已在两张卡同时注明。

## 未决问题

1. `run-settings` 归 `run` 还是 `cockpit`？本卡按模块归属放 `run`（它是 `runs/_run-settings.json`
   的数据模型，不是页面）；代价是 `tests/lib/cockpit/` 从 5 降到 4，`run/` 从 18 升到 19。
   若评审认为它是页面契约，改回 `cockpit/` 只影响一个套件与两处计数。
2. `delivery/` 只有 2 个套件（`pack`、`publish`）。按“目录 = 源码的组”立：接受 2，因为它诚实
   说明 delivery 主要经由 gate 证明。
3. `run/` 19 个套件，是否要二级目录？本卡不做：那会引入第二个轴（协议阶段），而阶段轴已经由
   `gates/` 承担。
4. 是否把 `scripts/bsim/README` 的 verb→file 表并进同一条守卫？本卡不并：它已有自己的守卫
   （`doc-structure` 对 `COMMANDS` 的断言），并进来只会把两种地址混成一张表。

## 下一步

1. `pnpm openspec:new lib-group-vocabulary --issue 2026-11-15-lib-group-vocabulary`，设置
   `skip_specs: true`（只动布局、守卫与文档，无行为 delta）；class 由 change 定。
2. 阶段 A（收紧守卫）：把 `doc-structure:97` 从“提到过”改成“每个平铺模块恰好一行”，
   `gates` 行按 `gates/*.mjs` 通配断言目录非空；补 `posture`、`run-settings`、`navigation` 的行归属。
3. 阶段 B（测试改名）：`tests/lib` 六目录 + `tests/hitl` + `core/` 解散 + `env` 去 `tests/cli`。
4. 阶段 C（跟随）：`docs/spec-trace.md`、158 处内联路径、`package.json` 里的显式测试路径。

## 方案与取舍

**规则（与研究页 R1–R3 一致）**：目录跟着 seam 或 carrier，不跟着关键词；平铺命名空间由一张
被守卫的表当地图；测试组只借源码的组名（六个表行 + `host`/`cockpit` 两个 carrier，后者是旧卡
阶段 2 的临时状态）。

**目标树**：

```text
src/lib/（不动文件，6 行表）   run 12 · gates 17 · case 7 · delivery 7 · evidence 3 · method 7
tests/lib/                     run 19 · gates 13 · case 7 · evidence 6 · method 4 · delivery 2
                               （合 51；host 6 + cockpit 4 不动，留给旧卡阶段 2）
tests/hitl/                    2（answers + egress）
tests/cli/                     +1（env，它读 scripts/bsim/env.mjs）
```

搬迁量：17 个文件 + 1 个目录改名（`state/`→`run/`）+ 3 个新目录 + `core/` 消失；产品 `.mjs` 零改动。

**取舍 A（本卡）：一套词汇 + 收紧一条守卫；B（不选）：给 `src/lib` 建六个目录。**

| | A 词汇 + 收紧守卫 | B 源码建目录 |
|---|---|---|
| 动作 | 修表、改 17 个套件的位置、收紧一条断言 | 294 行 `src/lib/` 引用 + 51 行 coverage ledger + 21 处内联路径 + 守卫重写 |
| 收益 | 模块名 → 表 → 组 → 目录，一步；消除 17 个错放；两树同名 | 浏览更顺；仍需同一张表才能守卫“这个文件属于哪组” |
| 代价 | 17 次移动 + 158 处内联路径 + 2 张表 + 1 条断言 | 294 行引用 + 51 行 ledger + 1 条守卫重写 |
| 何时 | 现在 | 触发条件出现时（`src/lib` > 45 模块；某组获得共享 interface；某组出现第二个消费者） |

不选 B 的理由不是“贵一个数量级”（实测约 1.9 倍）：**B 的收益与已有的表重复，而 A 消除的
17 个错放是表修不了的**；且 A 是 B 的前置，词汇先定，B 之后才是一次纯 `git mv` + import 重写。
B 的触发条件写进研究页，不再每次重争。

## 验收标准

- AC1: `doc-structure` 的 src map 断言从“提到过”改为“每个平铺 `src/lib/*.mjs` 恰好出现在 6 行
  之一”；`gates` 行按 `gates/*.mjs` 通配并断言目录非空；`posture`、`run-settings`、`navigation`
  落到 `run` 行。移走一个模块但不改表 = 红（红证明见 change 的 tasks）。
- AC2: `tests/lib/` 下是六个组目录加两个 carrier（`host/` `cockpit/`）共 8 个目录，无平铺套件；
  `core/` 与 `state/` 不再存在；六个组合计 51 个套件，`tests/lib` 合计 61 个，`pnpm test`
  发现的套件总数仍为 168。
- AC3: `tests/hitl/` 含 `answers`、`egress` 两个 subject 的套件；`tests/cli/` 下出现 `env`
  套件且仍在 spec lane；`tests/lib/README.md` 的表按 8 行写成（六组 + 两个 carrier），
  与盘上双向一致，且 CLI-driving 列表等于真正 spawn 的套件。
- AC4: 六个组名在 `src/README.md` 与 `tests/lib/` 中逐一同名（一条断言同时读两处）；
  `tests/lib/host/`、`tests/lib/cockpit/` 作为声明过的 carrier 例外被守卫点名，不与六行冲突。
- AC5: `docs/spec-trace.md` 中每个 `tests/lib/...` proof 路径存在；`tests/README.md` 的
  “Find the suite” 行跟随新路径；`package.json` 的 `test:bilingual` 路径有效；`pnpm test`、
  `pnpm openspec:check`、`pnpm verify:fast` 全绿。
- AC6: `packages/bizsim-pack/src/**/*.mjs` 无改动（`git diff --stat` 对 `.mjs` 为空）；无行为 delta。

## Change map

- change_count: 1
- changes: lib-group-vocabulary
- carried_by: —
- why_this_many: 一条规则、一棵测试树、一条守卫共享同一组名字；拆成两个 change 会让第一个落一条无法反向断言的空守卫。
- not_split_because: 守卫的红与改名后的绿必须同一次落地；这是 `skip_specs` 的布局/文档改动，不切 capability。
- landing_order: A 收紧守卫 → B `tests/lib` 改名与搬迁 → C `spec-trace` 与内联路径

## 落地关联

- change: `lib-group-vocabulary` (archived 2026-11-15)
