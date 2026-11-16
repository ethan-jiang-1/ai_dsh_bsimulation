---
topic: subdir-vocabulary
intent: 定义「源码树与测试树如何分组才叫对应」的规则、目标树、代价与触发条件，作为 issue 的论证底稿
---

# 两棵树一套词汇

> 一句话：源码 `lib` 的问题是它的地图只查“提到过”，测试树的问题是它发明了第四套组名。
> 先收紧地图、再让测试组借用同一套词；给源码建目录不是错，是**晚一步买、且现在不便宜**的那件事。

## 判断口径

“对应”不是目录长得像，而是**一次查找能不能走完**。六个消费者按各自知道的名字进来：

| 消费者 | 按什么名字进来 | 读到哪里 |
|---|---|---|
| DSH Loader | `dsh.bundle.patch[6]` | `cordis.patch.yml`、`presets/*/preset.patch.yml` |
| 模型 | `skill-filesystem` 的 `bundledSkillDir` | `presets/<role>/skills/`、`scaffold/AGENTS.md`、`scaffold/templates/run/**` |
| DSH host | 包 `main` | `src/index.js` → `src/{hitl,host,cockpit,lib}` |
| Web 客户端 | `exports["./client"]` | `src/client/client.js`（由 `src/client/*.mjs` + `surfaces/` 构建） |
| shell / 模型 | `bin`、`scripts.bsim` | `scripts/bsim/cli.mjs` → `commands/*` → `src/lib` |
| 维护者 / agent / CI | `pnpm verify`、`pnpm test`、一个模块名 | `checks/**`、`tests/**`、`src/lib`、`docs/**` |

规则因此必须能被检验：**从一个消费者知道的名字出发，路径必须可推导**。可推导的东西分两种——
目录，或一张被守卫的表。本仓两种都有，但只有前者被当成结构，后者被当成文档。

## 四条事实

1. **地图有一条守卫，但它只查“提到过”。** `doc-structure.spec.mjs:97` 要求每个 `src` 文件在
   `src/README.md` 出现过，12/12 通过；出现即可，不要求在分组表里占一行。于是 `posture`、
   `run-settings` 停在页首入口表，分组表只覆盖 34/36。漂移是真的：增删**平铺** `src/lib` 模块的
   20 次提交里 13 次没改这张表；另 5 次只动 `gates/*`，表用通配覆盖，不算漂。
2. **没有可用的依赖分组。** `src/lib` 的 import 图是 51 个点的一个连通块 + 2 个孤点；平均闭包
   9.33（36 个平铺模块）／11.25（含 gates 53 个）；按依赖切只能切出“全部一组”。
3. **只有 `gates/` 通过了 interface 测试。** 17 个文件各自可独立调用，又共享一个契约
   （`checkX(runDir)` → 错误表）和一个注册表（`check.mjs` 的 `CHECKS`）。其余 36 个模块里：
   `case-*` 只是前缀（7 个不同的动词）；run 组是围绕 `state.json` 的一组工具；`brief*` 确实
   共享一个界面——但那个界面是 **facade**（`brief.mjs`），seam 已经存在，目录只会把同一件事
   说第二遍。
4. **名字不承担地址。** 141/168 个套件 basename 在源码里没有同名模块；`src` 内有 6 个重复
   basename（`brief`×3、`cases`×3、另 4 个 ×2），合并 `scripts/bsim` 后是 12 个。文件名级镜像
   从一开始就不可能，只能做目录级或表行级。

## 规则

**R1 目录跟着 seam 或 carrier，不跟着关键词。**
成员的准则是二选一：各自暴露同一契约（`gates/`），或同属一个 carrier（`host/` `cockpit/`
`client/`、`checks/<家族>/`）。反例同样是二选一：重复的文件名前缀**不是** seam（它是表的行）；
已经藏在一个 facade 后面的内部实现**不是**目录候选（seam 已存在，目录只是说第二遍）。

**R2 表是地图，并且必须被守卫。**
平铺命名空间的地图是 `src/README` 的分组表。它要 100% 点名、双向断言（每个平铺模块恰好一行、
每行至少一个模块）。`gates/` 一行是通配（`gates/*.mjs`），守卫断言目录非空，不逐文件点名——
否则 17 个 gate 要么被塞进 17 行，要么让守卫在第一天就红。

**R3 测试组借源码的词汇，不发明第四套。**
`tests/lib/<dir>` 的目录名 ∈ {分组表的 6 行} ∪ {`src/` 下的 carrier 目录，`host` `cockpit`}。
后者是旧卡阶段 2 的临时状态：它们升到 `tests/` 顶层后，`tests/lib` 只剩 6 行。今天必须是
八个目录，守卫也得写成八个，否则它第一天就红。

R1 只管**源码模块目录**。测试目录不是 seam，是浏览分区：它借表的行名，让 64 个套件不必平铺；
它的正确性由 R2 的表加一条断言保证，不由 interface 保证。把两者混为一谈，就会要求测试目录也
“共享一个契约”，而测试套件之间本来就没有契约。

## 目标树

源码侧**不动文件**，只让表成为权威（6 行，53 个模块）：

| 组 | 模块 | 数 |
|---|---|---:|
| `run` | `state` `check` `init` `ledger` `decisions` `digest` `posture` `run-settings` `paths` `workspace` `setup-record` `navigation` | 12 |
| `gates` | `gates/*.mjs` | 17 |
| `case` | `pack-id` `compat` `case-create` `case-adopt` `case-export` `case-tar` `case-archive` | 7 |
| `delivery` | `publish` `brief` `brief-core` `brief-readiness` `brief-render` `pack` `manual` | 7 |
| `evidence` | `session-log` `trace` `present-receipt` | 3 |
| `method` | `research` `calc` `document` `md` `read` `write` `value` | 7 |

两处小修：`navigation` 从独立一行并入 `run`（一行一个模块不是组）；`posture`、`run-settings`
补进 `run`。

测试侧**本卡只动 `tests/lib` 与两个套件**：

```text
tests/lib/
  run/        19   state 12 + core 5 + gates/posture + cockpit/run-settings
  gates/      13   16 个里减去 posture、publish、present-receipt
  case/        7   不动（compat/portability 的 subject 是 case）
  evidence/    6   5 + present-receipt
  method/      4   core 的 document/md/calc + evidence/research
  delivery/    2   core 的 pack + gates/publish
tests/hitl/    2   state/hitl + evidence/egress
tests/cli/    +1   core/env（它读 scripts/bsim/env.mjs，从来不是 lib）
```

搬迁量：**17 个文件 + 1 个目录改名（`state/`→`run/`）+ 3 个新目录（`method/` `delivery/`、
`tests/hitl/`）+ `core/` 消失**；产品 `.mjs` 零改动。`tests/lib/host` 6 个与 `tests/lib/cockpit`
4 个不动，留给旧卡阶段 2。

**对应到什么程度**：名对名，不是树对树。落地后同时是源码目录的只有 `gates/` `host/` `cockpit/`
三个；`run` `case` `evidence` `method` `delivery` 是表行名。这是有意的：源码没有这些目录，
假装有只会让两棵树一起漂。

## 为什么不是给 `src/lib` 建目录（B）

B 可行，也和 DSH 的先例一致（`vendor/dsh` 的 `tests/` 镜像 `src/` 子目录）。不做的理由：

1. **删除测试不通过。** 删掉源码的目录层，复杂度不重现，只是 import 变短：没有调用方要重组，
   没有 interface 收缩。测试侧相反——删掉分组，`tests/lib` 变成 64 个文件的平面，浏览成本
   立刻出现，所以测试目录通过了同一个测试。**同一个测试，两个结果，因为两边的导航结构不同**：
   源码有 import 图可以走，测试套件没有（一个套件可以 import 任意多个模块）。
2. **目录是第二张地图，同样会漂。** 没有任何守卫能判断“这个文件属于 `run/`”而不先写一张表；
   既然守卫必须存在，就让表成为守卫。表还能按 subject 搜索（`grep ledger` 直接到行），
   目录不能——目录要求你先知道组名。
3. **价格可比，不是数量级。** A（测试改组 17 次移动）≈ 196 个条目：38 行代码引用、158 处
   文档内联路径、2 张表、1 条守卫。B ≈ 366 个条目：294 行 import、51 行 coverage ledger、
   21 处内联路径、1 条守卫要重写。约 1.9 倍，且**种类不同**：A 的错误由 `docs-links` 一条条
   报红，B 的错误由测试与 coverage 门报红——两者都机械。真正的不对称是：**B 的收益（浏览）
   与表重复，而 A 的收益（消除 17 个错放）是表修不了的**。A 还是 B 的前置：词汇先定，B 之后
   才是一次纯 `git mv` + import 重写。

B 的触发条件（写下来，避免每次评审重新争）：

- `src/lib` 平铺模块 > 45；或
- 某一组出现共享 interface（一个 facade/注册表，像 `check.mjs` 那样）；或
- 该组出现第二个消费者（不只是 host/CLI 各读各的）。

## 分阶段

| 阶段 | 内容 | 风险 |
|---|---|---|
| A | 收紧 `doc-structure:97`：每个平铺模块恰好一行；`gates` 行按通配断言非空。补 `posture`、`run-settings`、`navigation` 的行归属 | 低；一条断言 + 一张表 |
| B | `tests/lib` 六目录 + `tests/hitl` + `core` 解散 + `env` 去 `tests/cli`；17 次移动 | 中；17 个文件 + `tests/lib/README` + `tests/README` + 布局断言换值 |
| C | `docs/spec-trace.md` 的 proof 路径、158 处内联路径、`package.json` 的显式路径 | 中；机械，`docs-links` 逐条报红 |

不做：`tests/checks` 家族（旧卡阶段 1）、`contracts` 解散（旧卡阶段 2）、`src/lib` 搬迁。

## 与既有决定的关系

- **`test-tree-carrier-mirror`（研究，已定性）** 选了 A：`tests/lib` 平铺、源码不动。本页保留
  “源码不动”，**不保留平铺**：37 个残余套件平铺回 `tests/lib/` 根，会把今日 7 个目录的浏览性
  换成平面，和“找东西容易”相反。方向相同，落点不同。
- **`test-tree-carrier-migration`（issue，待落地）**：阶段 0（表与守卫）与阶段 1（checks 家族）
  不受影响；阶段 2（carrier 升格、`contracts` 解散）仍归旧卡——但本页**提前落其中一小块**
  `tests/hitl/`，因为 `state/hitl` 与 `evidence/egress` 证明的是 `src/hitl` 的两个模块，留在
  `run/` 或 `evidence/` 都是错放。这一块已在旧卡与本卡同时注明。
- 旧卡已经标注：阶段 3、AC4、`landing_order` 三处指向本卡（2026-11-15）。剩下的人工动作是
  旧卡归档时确认它不再声称平铺。

## 结论

源码侧不建目录：先收紧那张只查“提到过”的地图，让它要求“恰好一行”。测试侧借源码的 6 个组名，
解散 `core/`，把 17 个错放的套件送回它们证明的组。两棵树由此共享一套词汇，R1–R3 由一条双向
守卫钉住；给源码建目录留一个显式触发条件，而不是留一个争论。
