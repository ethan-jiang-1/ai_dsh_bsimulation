---
topic: test-tree-carrier-mirror
intent: 定义“测试目录如何与源码 carrier 对应”的规则、目标树、代价与取舍，作为 issue 的论证底稿
---

# 测试树镜像 carrier

> 2026-11-15 独立复核后修订：lane 归后缀不归目录；doc-structure 只查 4 份 README；lib 平铺不等于 36↔36 双射。修订点见审计材料的“复核记录”。

## 判断口径

这里的“对应”不是代码依赖图，而是**谁按路径找东西**。本仓的目录有六个消费者：

| 消费者 | 按什么名字进来 | 读到哪里 |
|---|---|---|
| DSH Loader | `dsh.bundle.patch[6]` | `cordis.patch.yml`、`presets/*/preset.patch.yml` |
| 模型 | `skill-filesystem` 的 `bundledSkillDir` | `presets/<role>/skills/`、`scaffold/AGENTS.md`、`scaffold/templates/run/**` |
| DSH host | 包 `main` | `src/index.js` → `src/{hitl,host,cockpit,lib}` |
| Web 客户端 | `exports["./client"]` | `src/client/client.js`（由 `src/client/*.mjs` + `surfaces/` 构建） |
| shell / 模型 | `bin`、`scripts.bsim` | `scripts/bsim/cli.mjs` → `commands/*` → `src/lib` |
| 维护者 / CI | `pnpm verify`、`pnpm test` | `checks/**`、`tests/**`、`docs/**` |

一次查找 = 从一个消费者知道的名字（gate 名、动词名、模块名、skill 目录）出发，按路径走到文件。
所以规则要写成可检验的形式：**一个套件的地址必须能从它证明的 carrier 推导出来。**

## 现状：四棵树，四种轴

| 树 | 轴 | 规模 |
|---|---|---|
| `packages/bizsim-pack/src` | 按 carrier（`lib` 平铺 + `lib/gates` + `cockpit` + `host` + `hitl` + `client`） | 82 个 `.mjs` / 13 439 行 |
| `tests/lib` | 按关切（state/gates/evidence/case/host/cockpit/core） | 63 个套件（39 spec + 24 e2e） |
| `tests/checks` | 按证据类型（一个平铺目录） | 52 个套件 |
| `checks/` | 按调用者（gates/release/backlog/openspec/audit/verify/test…） | 66 个脚本 / 8 927 行 / 13 个目录 |

三处不一致是可复算的：

1. `tests/lib` 的 7 组里只有 `gates/` `host/` `cockpit/` 是源码目录；`state` `case` `evidence` `core` 在源码里没有同名目录。36 个平铺模块落进 6 组，没有规则；`core` 同时装着 method（document/md）、run（paths/run-record/isolation）、delivery（pack）和 cli（env）。
   注意：目录级对应不等于文件名级对应——`src/host` 是 {receipts, session-link, workspace}，而 `tests/lib/host` 是 {host-apply, host-directory, host-publish, host-receipt, host-session-link, host-workspace}，6 个里只有 2 个 basename 相同。
2. `tests/checks` 52 个文件平铺，它证明的 `checks/` 有 13 个目录。按静态 import 计：38 个套件 import 了 `checks/<家族>/` 的脚本；14 个没有，其中 12 个完全不 import `checks/` 下任何脚本，`terms` 与 `distribution-contract` 只 import 根上的 `checks/terms.mjs`。`verify` 打印的是 gate 名，不是套件名。
3. `tests/contracts` 没有 carrier：21 个文件里 4 个读 `src/client`、1 个读 `presets/`、其余读 README / `docs/` / `openspec/`。

另一组事实说明“文件名不能当地址”：源码里有 12 个重复 basename（`brief` `calc` `cases` `check` `compat` `ledger` `pack` `process` `research` `settings` `trace` `workspace`），`workspace.mjs`、`brief.mjs`、`cases.mjs` 各存在 3 份。

## 规则

**测试目录镜像 carrier：目录对目录，文件名对 subject（模块或流程）。没有 carrier 的目录必须显式声明例外。**

carrier 有四类：

1. **产品 carrier**：`src/*`、`src/lib/gates`、`scripts/bsim`、`presets/`、`scaffold/`
2. **工具 carrier**：`checks/`
3. **文档 carrier**：`docs/`、`openspec/`
4. **例外**：`installation`（安装由 host 拥有，仓库里没有对应目录；显式声明）

跨 carrier 的套件（`lifecycle` 动词链、浏览器入口、tarball install）住 `tests/cli` 与 entry lane，并在表里声明自己是 surface。

**关于 lane 的更正**：lane 由后缀决定，不靠目录。`assignLane('tests/gates/x.test.mjs')` 仍返回 checks（`.test.mjs` 是 checks lane 的 suffix），`pnpm test:checks` 照样跑到它。`tests/checks/` 前缀的唯一作用，是让一个**非** `.test.mjs` 的文件按路径进 checks lane（并由 `misdeclaration` 报“checks 套件必须以 .test.mjs 结尾”）。所以“家族目录必须留在 `tests/checks/` 下”不是 lane 约束，而是**地址约定**：gate 名 → `checks/<家族>/` → `tests/checks/<家族>/` 同名，那条路最短。

## 目标树

```text
tests/
  lib/                              ↔ src/lib（文件名 = subject；现有 15/36 模块同名）
  lib/gates/                        ↔ src/lib/gates
  cockpit/  host/  hitl/  client/   ↔ src/*
  cli/                              ↔ scripts/bsim
  presets/  scaffold/               ↔ 模型可见资产
  checks/
    gates/ release/ backlog/
    openspec/ audit/ quality/ test/ ← checks/ 同家族（38/52）
    *.test.mjs                      ← 跨家族与 repo 形状（14/52）
  docs/                             ↔ docs/ + openspec/
  installation/                     ← 例外
  helpers/  fixtures/               ← infra，不是 carrier
```

`tests/lib` 保持平铺，但**不承诺 36↔36 双射**：今天 36 个残余套件里只有 15 个与模块同名，其余 21 个是流程名（`human-control` `comparison-set` `h2-no-candidate`…）或旧组名（`permissions` `isolation` `bp-source`）。平铺的收益是“名字即 subject、没有第四层分类”，不是“每个模块必有同名文件”；覆盖由 README 的 subject 表 + 守卫保证，不靠改名。

## 为什么是这些名字

| 目标目录 | 证据 |
|---|---|
| `tests/lib/gates` | 已是 `src/lib/gates` 的同名镜像；16 vs 17 |
| `tests/{host,cockpit}` | 今天埋在 `tests/lib/` 下；目录精确，文件名不精确（host 6 个里 2 个、cockpit 5 个里 2 个同名） |
| `tests/hitl` | `answers` 在 state、`egress` 在 evidence，两个模块被劈开；`src/hitl` 只有 2 个文件 |
| `tests/client` | 19 个模块没有家；6 个契约文件读它；`client/surfaces` 0/5 被证明 |
| `tests/presets` `tests/scaffold` | 模型读的主界面；测试散在 `contracts/presets.spec.mjs`、`checks/manual-shape`、`readme-manual-commands`、`doc-structure` |
| `tests/checks/<family>` | 家族名 = 目录名 = 红灯打印的 gate 所在目录 |
| `tests/docs` | 契约测试读 `docs/`+`openspec/`，它们有 carrier，只是没被这么叫 |

## 代价模型

搬一个套件要同步的地方（更正：doc-structure 只查 4 份 README；docs 由 `docs-links` 查）：

| 位置 | 规模 | 由谁守 |
|---|---|---|
| `docs/spec-trace.md` | 182 行；77 个被点名的 proof 文件（lib 42 / cli 17 / contracts 8 / installation 3 / checks 7） | `tests/contracts/spec-trace.spec.mjs` |
| `spec-trace.spec.mjs` 的 internal-unit 围栏 | 禁止 run-gates 的 proof 指向 `tests/lib/core/`；core 平铺后该正则不再命中任何文件 | `spec-trace.spec.mjs:92-108` |
| `tests/README.md` / `tests/lib/README.md` | 顶层目录表、组表；内联路径只查这 2 份（另 2 份是 `src/README.md`、`src/client/README.md`） | `doc-structure.spec.mjs:196-212` |
| `docs/**`、`_backlog/research/**` 的内联 `` `tests/...` `` | 148 处引用（8 个 docs 文件）；**研究题目录不在排除名单里**，本页的现存路径在搬迁后会让 `docs-links` 变红 | `checks/gates/docs-links.mjs` |
| `tests/contracts/client-harness.spec.mjs` | 写死 5 个 `tests/contracts/cockpit-*.spec.mjs` 路径 | 它自己 |
| `tests/checks/lane-ssot.test.mjs` | 断言 `schema.yaml` 里写着 `tests/checks/lane-ssot.test.mjs`；搬进 `tests/checks/test/` 会同时打破断言与 schema | 它自己 + `schema.yaml` |
| `package.json` | `test:bilingual` 里 7 个显式路径 | 无 gate，纯命令 |
| `docs/testing.md` | lane 表写 `tests/checks/*.test.mjs` | `lane-ssot.test.mjs` |
| `tests/contracts/doc-structure.spec.mjs:142` | 写死七个组名 + 禁止 `tests/lib` 平铺 | 自证 |

结论：机械，但**不是**“git mv 完事”。一次只搬一族、一次只改一处守卫。

## 取舍

**A 平铺 lib（推荐）与 B 源码先分组互斥。**

| | A 平铺 | B 分组 |
|---|---|---|
| 动作 | `tests/lib` 一文件一 subject；`host/cockpit/gates` 各自成目录 | 先把 `src/lib` 按 README 七行建成六个目录，测试再镜像 |
| 代价 | 重开 `doc-structure:142` 的七组断言；补一条 subject 覆盖守卫；**不要求**把 21 个非模块名改掉 | 39 个 importer 重写 + 重开 `src/README` 的“gates/ 是唯一子目录” + 测试再搬一次 |
| 收益 | 少一层分类；名字即 subject；模块覆盖一眼可见（现有 6 个未被点名：`brief-core` `brief-readiness` `case-create` `read` `setup-record` `value`） | 维护者改一个概念少开 10–16 个文件 |
| 何时 | 现在 | 有独立需求（闭包真的在拖慢改动）时再单开卡 |

选 A。理由：B 的收益是源码维护者的 locality，和“测试找东西”不是同一件事；用测试目录去逼源码重构，会把两件事的风险绑在一起。

其余取舍：

- **不压平 `checks/`**：它的分组按调用者，比测试侧更接近真实；镜像方向是 checks → tests。
- **不把测试搬进 `packages/`**：覆盖率 include 是 `packages/bizsim-pack/**`，搬进去会把测试算成产品代码；lane 发现也要改成走两棵树。
- **`tests/contracts` 解散**：client 契约 → `tests/client`，presets → `tests/presets`，docs/spec → `tests/docs`，repo 形状留 `tests/checks/` 根。没有 carrier 叫 contract。
- **顺手两处 deepening**：`brief{,-core,-readiness,-render}` 四合一（728 行、7 个测试只认 facade、内部 0 测试）；`case-tar` 并入 `case-export`（唯一调用者）。它们与镜像无关，可独立开卡。

## 分阶段

| 阶段 | 内容 | 风险 |
|---|---|---|
| 0 | 立表和守卫：`tests/README` 的 carrier 表 + `doc-structure` 双向断言 | 低；纯新增 |
| 1 | `tests/checks` 按 7 家族分；跨家族留根 | 中；52 个文件 + spec-trace 若干行 |
| 2 | 五个 carrier 升一等 + `contracts` 解散 + `tests/docs` | 中；~40 个文件 + client-harness 的 5 个路径 |
| 3 | `tests/lib` 平铺（重开七组断言；补 coverage 守卫） | 中；36 个文件 + 一处守卫 + spec-trace 围栏 |
| 4（可选，独立卡） | 源码侧七行变目录 | 高；重开 `src/README` 决定 |

## 结论

测试树镜像 carrier，不镜像关切；`checks` 按家族、五个 carrier 各自成目录、`lib` 平铺成一文件一 subject；用一张表和一条双向守卫把“地址可从 carrier 推导”钉住；源码侧分组不在本议题内。
