---
topic: subdir-vocabulary
intent: 2026-11-15 的时点测量：四棵树规模、已有守卫的强度、套件→组归属、地图漂移、两条路的代价与 DSH 对照，全部可复算
---

# 2026-11-15 时点测量

口径：仓库根 HEAD `6d436b8`，工作区干净。数字用 `find` / `git` / import 图脚本复算，
**不引用** `2026-11-15-test-tree-carrier-mirror` 的数字；两页可互相校对，但互不作为证据。

## 1. 四棵树

| 树 | 文件 | 结构 | 轴 |
|---|---:|---|---|
| `packages/bizsim-pack/src` | 82 `.mjs`（+ 生成 `client.js`） | `lib` 36 平铺 · `lib/gates` 17 · `client` 18 · `cockpit` 6 · `host` 3 · `hitl` 2 | 机制 |
| `packages/bizsim-pack/scripts/bsim` | 24 | `cli/args/env/workspace/profile-patch` 5 + `commands` 19 | 动词表 |
| `packages/bizsim-pack/presets` + `scaffold` | 16 + 45 | 5 role × preset + 11 skill；手册 4 + `templates/run` 41 | 模型可见 |
| `checks/` | 68 | 13 个目录（gates 21 · release 20 · backlog 5 · openspec 5 · test 4 · verify 4 · audit 3 · quality 1 · build/evidence/mutants/report 各 1 · 根 1） | 调用者家族 |
| `tests/` | 168 套件 | `lib` 64 · `checks` 53 · `cli` 23 · `contracts` 21 · `installation` 5 · `entry` 1 · `evidence` 1 | 关切 |

复算：`find packages/bizsim-pack/src -name '*.mjs' | wc -l`；
`find tests -type f \( -name '*.spec.mjs' -o -name '*.e2e.mjs' -o -name '*.test.mjs' -o -name '*.entry.mjs' \) | wc -l`。

## 2. 已经有一条地图守卫，但它只查“提到过”

`tests/contracts/doc-structure.spec.mjs:97` 的 `the src map names every source module` 遍历 `src`，
要求每个 `.mjs`/`.js` 在 `src/README.md` 里**出现过**；它今天 12/12 通过。问题是：

- **一维**：出现即可，不要求在分组表里占一行。`posture`、`run-settings` 出现在页首入口表，
  所以算“点名过”；分组表实际只覆盖 34/36。
- **漏掉真正的漂**：增删**平铺** `src/lib` 模块的 20 次提交里，13 次没改 `src/README`（65%）；
  另 5 次只动 `gates/*`，表用 `gates/*.mjs` 通配覆盖，不算漂。

所以收紧这条断言是**改一条已有的守卫**，不是新增门。它也是 `src/lib` 搬迁会撞上的那条守卫
（搬完所有路径要同时改）。

## 3. 测试套件 → 它证明的组

归属口径（本页唯一口径，先写死再数）：

- in-process `.spec.mjs`：按 static import 的模块归组；
- spawn 产品的 `.e2e.mjs`：按 **subject**（它命名的动词/流程）归组，因为 e2e 会顺手 import 邻居，
  按 import 会把它误判到邻居组。

按这个口径，64 个 `tests/lib` 套件里 **47 个与现目录一致，17 个不一致**：

| 现目录 | 套件 | 实际证明 | 该去哪 |
|---|---|---|---|
| `gates/` | `posture` | `lib/posture` | run |
| `gates/` | `present-receipt` | `lib/present-receipt` | evidence |
| `gates/` | `publish` | `lib/publish`（+init/state/trace） | delivery |
| `evidence/` | `research` | `lib/research` | method |
| `evidence/` | `egress` | `hitl/egress` | hitl |
| `state/` | `hitl` | `hitl/answers` | hitl |
| `cockpit/` | `run-settings` | `lib/run-settings` `lib/posture` `lib/state` | run |
| `core/` | `document` `md` `calc` | `lib/document` `lib/md` `lib/calc` | method |
| `core/` | `pack` | `lib/pack` | delivery |
| `core/` | `paths` `run-record` `isolation` `permissions` `bp-source` | `lib/{paths,check,init,state}` | run |
| `core/` | `env` | `scripts/bsim/env.mjs` | `tests/cli` |

口径细节：`case/compat.e2e` 与 `case/portability.e2e` 都 spawn `bsim`，import 到的
`agent-pack`/`state` 是邻居，subject 仍是 case，**不搬**；47 个“一致”里包含它们。

把上表套到全部 64 个套件：run 19 · gates 13 · case 7 · evidence 6 · method 4 · delivery 2
（合 51，即 `lib` 六组）+ `tests/hitl` 2 + `tests/cli` 1 = 54；`host` 6 · `cockpit` 4 不动 = 64。
**无遗漏、无重复。**

## 4. 名字承担不了地址

| 事实 | 数 | 复算 |
|---|---:|---|
| 套件 basename 在源码里没有同名模块 | 141 / 168 | 逐个 `src/**` basename 比对 |
| `src` 内的重复 basename | 6（`brief`×3、`cases`×3、`process`/`settings`/`trace`/`workspace`×2） | `find src \( -name '*.mjs' -o -name '*.js' \) \| xargs -n1 basename \| sort \| uniq -d` |
| 加上 `scripts/bsim` 后的重复 basename | 12（`brief`×4、`cases`×3、`workspace`×3 + 9×2） | 同上，两棵树合并 |
| `src/README` 分组表点名的 `lib` 模块 | 34 / 36（`posture`、`run-settings` 只在页首入口表） | 抓 `` `([a-z0-9-]+\.mjs)` `` 与目录比对 |

结论口径：文件名不能当地址（141/168），表也不自动同步（13/20）。**地图会漂，而不是文件太挤。**

另：`docs/00-index.md` 与 `CONTEXT-MAP.md` 都不索引模块路径（`grep 'src/lib|src/'` 无命中），
`src/README` 是唯一的模块地图。

## 5. 依赖形状

- `src/lib` 的内部 import 图是 **51 个点的一个连通块 + 2 个孤点**（`case-adopt`、`setup-record`）：
  按依赖分组只能得到“全部一组”。
- 平均闭包：36 个平铺模块 **9.33**；把 `gates/` 算进来（53 个）**11.25**；最大 `check.mjs` 39
  （17 个 gate 的注册表，结构性中枢）。
- 被 import 最多：`state` 28 · `document` 18 · `md` 17 · `paths` 15 · `read` 13。
- 共同修改（104 个触及 `src/lib` 的提交）：单文件 38、两文件 22；热对 `check+state` 11、
  `init+state` 9、`session-log+trace` 9、`paths+publish` 7。团块以 `state/check` 为心，**没有**
  六个干净的簇。

复算：对每个文件递归求 `from './x.mjs'` 闭包；共同修改用 `git log --name-only` 分块求对。

## 6. 两条路分别付什么

| 代价项 | A 测试改组（17 次移动） | B `src/lib` 六目录 |
|---|---:|---:|
| 代码引用行 | 38（`tests/lib/`） | 294（`src/lib/`，其中 run 组 179） |
| coverage ledger 行 | 0 | 51 |
| 文档内联路径 span | 158 处 / 15 个文件 | 21 处 / 12 个文件 |
| markdown 链接 | 26 条 / 20 个唯一目标（docs-links 根集口径，归档排除） | 同一量级，改的是各自那一半 |
| 守卫 | `doc-structure:142` 的七组钉死要换值；`tests/lib/README` 表要重写 | §2 的一维 map 守卫要重写；`src/README` 表要重排 |
| 合计条目（粗） | ≈ 196 | ≈ 366 |

约 **1.9 倍**，不是数量级差距。差别在**种类**：A 改的是散文里的路径，`docs-links` 会一条条
报红；B 改的是可执行 import 与 coverage ledger，测试与 coverage 门会报红。两者都机械、都可验证。
A 是 B 的前置：词汇先定，B 之后才是一次纯 `git mv` + import 重写。

## 7. DSH 对照

- `vendor/dsh/packages` 下 **336** 个 `tests/` 与 `src/` 同级；**1518** 个 `*.spec.ts`（含
  `.tsx` 共 **1819**），**0** 个落在 `src/` 里。
- 例子 `experimental/webworker-runtime`：`tests/{client,compile,node,polyfill,shell,storage,transport}`
  对应 `src/` 同名子目录，但没有对应子目录的模块拍平、还有 `tests/fixtures` 与
  `src/module-system` 无测试目录。
- 裁定：这是**先例，不是规则**。它成立的前提是源码**有**目录；而且本方案落地后，只有
  `gates/` `host/` `cockpit/` 三个目录同时是源码目录，其余五个是表行名。

## 8. 复算清单

```sh
find packages/bizsim-pack/src -name '*.mjs' | wc -l
find vendor/dsh/packages -type d -name tests | wc -l
find vendor/dsh/packages -name '*.spec.ts' | wc -l
grep -rn 'src/lib/' --include='*.mjs' packages tests checks probes dev | wc -l
grep -c 'src/lib' checks/quality/coverage-baseline.json
git log --name-status --pretty=format:__C__ -- packages/bizsim-pack/src/lib packages/bizsim-pack/src/README.md
grep -rho '`tests/lib/[A-Za-z0-9_./-]*`' --include='*.md' docs tests checks _backlog/research _backlog/issues openspec/specs | wc -l
```

## 9. 未计入

`runtime/`、`runs/` 是本地残留；`vendor/dsh` 只读，只作对照。归属按静态 import 与 e2e 的
subject 判定，不按运行时行为。
