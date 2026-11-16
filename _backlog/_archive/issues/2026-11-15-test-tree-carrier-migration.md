---
status: 已结
opened: 2026-11-15
type: Task
review: user
reviewed: 2026-11-16
reviewer: human:user
review_note: 用户决定强制归档（2026-11-16）：阶段 0–2 从未开始，卡内前提已被 lib-group-vocabulary 与后续改造作废，不再修补。AC1: tests/README.md（无 carrier/exception 表，未落地）AC2: tests/checks/lane-ssot.test.mjs（53 个平铺，未落地）AC3: tests/contracts/doc-structure.spec.mjs（contracts 仍存 21 文件，未落地）AC4: tests/lib/README.md（已被 lib-group-vocabulary 取代）AC5: pnpm openspec:check 与 pnpm test:checks 绿（332 pass / 54 files）验证的是归档本身，非本卡交付 AC6: _backlog/_archive/issues/2026-11-15-test-tree-carrier-migration.md
---

# Issue: 测试树按 carrier 镜像：映射表、守卫与分批搬迁

## 问题与期望结果

测试地址不能从它证明的东西推导出来：

- `tests/lib` 现在有 8 个组：6 个源码组（`run` `gates` `case` `delivery` `evidence` `method`）+ `host` `cockpit` 两个 carrier，共 61 个套件。此前的 `core` 已解散、`state` 已改名 `run`；本段的历史问题是“只有 `gates/` 等是源码目录，36 个平铺模块落进 6 组没有规则”。
- `tests/checks` 53 个文件平铺，它证明的 `checks/` 有 12 个目录；`verify` 红灯只打印 gate 名，不打印套件名。
- `tests/contracts` 21 个文件没有 carrier：4 个读 `src/client`、1 个读 `presets/`、其余读 README / `docs/` / `openspec/`。
- 源码里有 12 个重复 basename（`brief` `calc` `cases` `check` `compat` `ledger` `pack` `process` `research` `settings` `trace` `workspace`），`tests/lib/method/calc.spec.mjs` 与 `tests/cli/calc.e2e.mjs` 同名不同物。
- `tests/evidence/` 曾是孤儿：1 个套件，`tests/README.md` 没有它的行，靠 `tests/lib/README.md` 里一个子串混过守卫。**2026-11-15 清扫已补 `tests/README` 行、fixtures 子目录行，并把守卫改成按表格行匹配；** carrier 归属仍由阶段 2 决定。

期望：给定 gate 名、模块名、动词名或 skill 目录，维护者/agent 能在一次目录跳转内找到证明它的套件；新增套件必须选一个 carrier；没有 carrier 的目录显式声明例外，并被守卫看见。

## 当前情况

- 168 个已跟踪套件：`tests/lib` 61（8 组；含 `host`/`cockpit` 两个 carrier）· `tests/checks` 53 · `tests/cli` 24 · `tests/contracts` 21 · `tests/installation` 5 · `tests/hitl` 2 · `tests/evidence` 1 · `tests/entry` 1。
- 已有守卫：`tests/contracts/doc-structure.spec.mjs` 钉死 8 个组名并禁止 `tests/lib` 平铺；`tests/lib/README.md`、`tests/README.md`、`src/README.md` 双向点名；`checks/test/lanes.mjs` 按后缀或 `tests/checks/` 前缀分 lane。
- 53 个 `tests/checks` 套件里，41 个静态 import 了 `checks/<家族>/` 的脚本；12 个没有，其中 10 个完全不 import `checks/` 下任何脚本，`terms` 与 `distribution-contract` 只 import 根上的 `checks/terms.mjs`。
- 源码里有 30/36 个 `src/lib` 模块被某个套件点名；未点名的 6 个是 `brief-core` `brief-readiness` `case-create` `read` `setup-record` `value`。
- 论证、目标树与测量：[_backlog/research/2026-11-15-test-tree-carrier-mirror/](../research/2026-11-15-test-tree-carrier-mirror/README.md)。

## 未决问题

1. `tests/lib` 平铺（A）还是源码先分组（B）。本卡原按 A 立；B 若要做，另开卡（理由见研究页“取舍”）。
   （2026-11-15 补：研究 [subdir-vocabulary](../research/2026-11-15-subdir-vocabulary/README.md) 定性为“分组但不平铺、源码仍不建目录”，已开卡 [lib-group-vocabulary](../_archive/issues/2026-11-15-lib-group-vocabulary.md)；**阶段 3 与 AC4 被它取代，A 也不再执行**，阶段 0–2 与本条其余不动。）
2. `tests/checks` 的 12 个无家族套件留根还是并入 `tests/docs`。本卡按留根：lane 由 `.test.mjs` 后缀决定（`assignLane` 对任何 `.test.mjs` 都返回 checks，与目录无关），留在 `tests/checks/` 图的是“gate 名 → 家族目录”那条最短地址，不是 lane。
3. 评审级别。本卡改 `tests/contracts/doc-structure.spec.mjs`（布局守卫）与 `docs/testing.md` / schema 的 lane 表述，不碰 `checks/gates/`；建议 `class: normal`。
4. `brief` 四合一与 `case-tar` 并入是否随本卡。建议不随：它们没有目录依赖，独立开卡更小。

## 下一步

1. `pnpm openspec:new test-tree-carrier-migration --issue 2026-11-15-test-tree-carrier-migration`，`skip_specs: true`（只动测试布局、守卫与文档，无产品行为变化）。
2. 阶段 0（表与守卫）先落，再落阶段 1（checks 家族）。
3. 阶段 2（carrier 升格 + contracts 解散）作为同一 change 的后续 tasks；阶段 3（lib 平铺）已取消，不要写进 change。

## 方案与取舍

**规则**：测试目录镜像 carrier；目录对目录，文件名对模块名；没有 carrier 的目录必须显式声明例外。

carrier 四类：产品（`src/*`、`src/lib/gates`、`scripts/bsim`、`presets/`、`scaffold/`）、工具（`checks/`）、文档（`docs/`、`openspec/`）、例外（`installation`，安装由 host 拥有）。跨 carrier 的 surface 套件住 `tests/cli` 与 entry lane，并在表里声明。

**目标树**：

```text
tests/
  lib/                              current: 8 groups (run/gates/case/delivery/evidence/method + host/cockpit); no flattening
  cockpit/ host/ hitl/ client/      ↔ src/* (stage 2 carriers)
  cli/                              ↔ scripts/bsim
  presets/ scaffold/                ↔ 模型可见资产 (stage 2)
  checks/
    gates/ release/ backlog/
    openspec/ audit/ quality/ test/ ← checks/ 同家族（41/53）
    *.test.mjs                      ← 跨家族与 repo 形状（12/53）
  docs/                             ↔ docs/ + openspec/ (stage 2)
  installation/                     ← 例外
  helpers/ fixtures/ evidence/      ← infra + recorded-turn baseline
```

**取舍**：

- 不压平 `checks/`：它的分组按调用者，比测试侧更接近真实；镜像方向是 checks → tests。
- 不把 `tests/` 搬进 `packages/`：`--test-coverage-include=packages/bizsim-pack/**` 会把测试算成产品代码。
- `tests/contracts` 解散：client → `tests/client`，presets → `tests/presets`，docs/spec → `tests/docs`，repo 形状留 `tests/checks/` 根。
- `tests/lib` 平铺（A）**已由 lib-group-vocabulary 取代**：现行是 8 个组，不再把 61 个套件搬回平面；B（先给 `src/lib` 建六目录）的收益是源码维护者 locality，与“测试找东西”不是同一件事，单开卡。
- `tests/checks/` 前缀是 path-owned lane：任何重分组必须留在它下面，否则会静默变成 spec lane。
- 代价：`docs/spec-trace.md` 的 proof 文件要跟；`package.json` 的显式路径；`openspec/schemas/bizsim/schema.yaml` 点名 `lane-ssot`（`tests/checks/lane-ssot.test.mjs` 自证）；`doc-structure.spec.mjs` 的八组断言要换。
- 三个容易漏的连带：`tests/contracts/client-harness.spec.mjs` 写死 5 个契约路径；`spec-trace.spec.mjs` 的 `tests/lib/core/` 围栏已由 lib-group-vocabulary 改为按 suite 名 re-anchor；`docs-links` 走查 `_backlog/research`，本卡与研究页里的现存路径在搬迁后要一起改。
- 更正（2026-11-15 复核；当时 63 个套件，现 61 个）：`tests/lib` 平铺**不是**一模块一文件的双射——约 20 个与模块同名，其余是流程套件。规则是“文件名 = subject（模块或流程）+ README 的 subject 表 + coverage 守卫”，不强制改名。

## 验收标准

- AC1: `tests/README.md` 有一张表，每行 = 测试目录 ↔ carrier ↔ 消费者；`doc-structure.spec.mjs` 双向断言：每个套件目录在表里，表里每个 carrier 至少有一个目录或带 `exception` 字样。（2026-11-15 清扫已补 `tests/evidence/`、`fixtures/brief/`、`fixtures/page/` 行，并把守卫改成按表格行匹配；carrier ↔ 消费者两列仍待本卡。）
- AC2: `tests/checks/` 下出现 `gates/ release/ backlog/ openspec/ audit/ quality/ test/` 七个目录；`pnpm test:checks` 跑到的套件数与搬前相同；`checks/test/lanes.mjs` 未改（或只改注释）。
- AC3: `tests/{cockpit,host,hitl,client,presets,scaffold}` 各至少有一个套件；`tests/contracts` 不再存在，其每个文件有一个新家。
- AC4: `tests/lib` 下只剩 `gates/` 一个子目录；`tests/lib/README.md` 有一张逐文件的 subject 表（模块或流程）；守卫断言每个 `src/lib` 模块要么出现在表里、要么在豁免清单里（现有 6 个未点名模块必须落其一）。不要求文件名与模块逐一相同。（2026-11-15 被 [lib-group-vocabulary](../_archive/issues/2026-11-15-lib-group-vocabulary.md) 取代：`tests/lib` 按源码 6 个组名分组，不平铺；本条由该卡的 AC1–AC4 接管。）
- AC5: `pnpm verify:fast`、`pnpm test`、`pnpm openspec:check` 全绿；`docs/spec-trace.md` 每个 proof 路径存在。
- AC6: 搬动不改语义：每个被搬文件的 `test(` 数与搬前一致（逐文件对照；新增只允许出现在守卫与表里）。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: none: 本卡作废，不交付实现。阶段 0–2 从未开始（`openspec/changes/` 下始终无 `test-tree-carrier-migration`），且卡内假设已被后续改造作废：AC1 所依赖的 `doc-structure.spec.mjs` 八组断言已在 `2026-11-15-lib-group-vocabulary` 中换成 `LIB_GROUPS + LIB_CARRIERS` 守卫，AC4 与该卡的阶段 3 也已由同一张卡取代。用户于 2026-11-16 决定强制归档、不再修补："后面我们一调整了一大堆，有可能内容都老了，就不用管了"。
- not_split_because: 零 change：没有任何一部分值得保留为待办；仍需的“测试目录 ↔ carrier”规则若要重做，应按现行 `tests/` 与 `checks/` 形态另开新卡，而不是复活本卡。
- landing_order: none（无 change；阶段 0/1/2 未落地，阶段 3 已由 [lib-group-vocabulary](../_archive/issues/2026-11-15-lib-group-vocabulary.md) 取代）

## 作废说明

- 未落地的部分：阶段 0（carrier 表与双向守卫）、阶段 1（`tests/checks/` 七个家族目录）、阶段 2（`tests/{cockpit,host,hitl,client,presets,scaffold}` 升格与 `tests/contracts` 解散）。归档当日 `tests/checks/` 仍是 53 个平铺 `*.test.mjs`，`tests/contracts/` 仍有 21 个文件，六个 carrier 目录均不存在。
- 已过时的前提：卡内写“`doc-structure.spec.mjs` 的八组断言要换”，但该守卫现已是按 `src/README.md` 表格解析的 `LIB_GROUPS`/`LIB_CARRIERS` 形态，原文描述不再对应盘上代码。
- 仍成立且未做的事：`tests/README.md` 没有“目录 ↔ carrier ↔ 消费者”表，也没有 `exception` 声明；`tests/checks` 的家族归属仍无规则。这部分没有随归档消失，只是不再由本卡承载。

## 落地关联

- change: none (none: 本卡作废，不交付实现。阶段 0–2 从未开始（`openspec/changes/` 下始终无 `test-tree-carrier-migration`），且卡内假设已被后续改造作废：AC1 所依赖的 `doc-structure.spec.mjs` 八组断言已在 `2026-11-15-lib-group-vocabulary` 中换成 `LIB_GROUPS + LIB_CARRIERS` 守卫，AC4 与该卡的阶段 3 也已由同一张卡取代。用户于 2026-11-16 决定强制归档、不再修补："后面我们一调整了一大堆，有可能内容都老了，就不用管了"。)
