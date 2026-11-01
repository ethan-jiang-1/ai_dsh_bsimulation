# Issue: dev 通道与产品安装路径对齐 — 同机制 + 有界差异，且差异可对账

> 立卡: 2026-11-02 | 状态: 已结 | 类型: Task

> 参照：姊妹仓 `ai_dsh_deep_research` 的 issue `2026-11-02-dev-product-path-parity`
> （推敲：dev 通道与产品安装路径对齐——同机制、有界差异）。同一个思路：
> **不追求一模一样，追求同机制 + 有界差异 + 差异表外即红**。
> 本仓已经踩到同一类问题，而且有一处是**已发布物里的 dev 分支**。该文件在本仓之外，故不写链接。

## 问题与期望结果

**问题**：dev 里装插件确实走 `dsh plugin add`（机制同形），但**安装形态、runtime、home、重建语义、
以及产物里的解析分支**与用户路径不同，且没有任何地方登记。于是"dev 绿"只能说明"另一条路是通的"：

| # | 机制点 | dev | 产品 | 后果 |
|---|---|---|---|---|
| P1 | run 内 `bin/bsim` 解析 | 命中仓库 fallback | 走 PATH | dev 永远看不到 PATH 分支（详见下） |
| P2 | 安装形态 | `link:./packages/bizsim-pack` | `name@version` / tarball | linked 安装暴露仓库 `node_modules` 与未打包文件 |
| P3 | runtime + home | `vendor/dsh` 源码 (tsx) + `runtime/harness-home` | 全局 `dsh` + `~/.dsh` | 必然差异，但没说清哪些结论可迁移 |
| P4 | 重建语义 | `rm -rf runtime/harness-home/profiles/...` | `plugin add/remove` + 重启 | 增量路径（remove/重装）在 dev 里很少真正走过 |
| P5 | `bsim setup` 的 dsh | `--dsh <wrapper>`（release smoke 就是这样） | 不带，用 PATH 里的 `dsh` | `--dsh` 分支只在 CI 里被走过 |
| P6 | 差异可见性 | 无 parity 表 | —— | 新增差异不会红 |

**P1 是实测确认的，而且它躲在已发布物里**：
`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs:29-30` 在查 PATH **之前**先试
`<here>/../../../packages/bizsim-pack/scripts/bsim/cli.mjs`。dev 的 run 在 `<repo>/runs/case-x/`，
所以 `../../..` 正好落回仓库、命中 fallback；用户项目的同一路径不存在，才会走 PATH。
**同一个文件，dev 与用户走不同分支，且没有任何输出说明走了哪条。**
（67 §4 exception 2 把这写成 deliberate exception——本卡不动这个例外，只要求它**可观测、被登记**。）

**P2 是实测确认的**：`dsh plugin --profile <p> add link:./packages/bizsim-pack` 之后
`profiles/<p>/node_modules/dsh-bizsim-pack` 是指向仓库的符号链接，`packages/bizsim-pack/node_modules/`
随之暴露；tarball 安装只有 `files` 面（145 个文件）。目前 pack 零裸导入（`grep` 过），
所以风险被 `pack-artifact` + `pack-install` 两个门禁实际兜住了——但没有登记，
下次有人加一个裸导入时，dev 照样绿。

**期望结果**：用户路径上的每个机制点，dev 都真走一遍；差异只允许落在"调试必需"上，并写进一张
parity 表；表外新增差异 = 门禁红。**不追求一模一样。**

## 当前情况

- 已有 `dev-isolation` 门禁（`checks/gates/dev-isolation.mjs`）：它管**隔离**（home、3080、全局写），
  不管**机制同形**。
- `dev/README.md` 只有 `Isolation contract`，没有 parity 表。
- `checks/release/profile-smoke.mjs` 与 `pack-install` gate 走真 CLI + 真 tarball，是本仓比姊妹仓强的地方：
  安装机制至少有一个真实证据点。但它们是 CI 证据，不是 dev 手感证据。
- `docs/guides/62-plugin-authoring.md:42-44` 仍把 `link:` 当 dev 首选，且 50-56 行还是
  "Plugins 页 + `bsim setup`" 的旧叙事——上一张卡（D92）已把对外安装面改成三行 DSH 命令，
  这份作者指南没跟上。
- `docs/guides/64-repo-hygiene.md:81` 说 `dev/overlays/*.yml` 是 opt-in dev patches，但没说
  "带 overlay 跑出来的绿不能当作产品结论"。

## 方案与取舍

### P0 · 让产物里的解析分支可观测（唯一的行为改动）

`bin/bsim`（run 内解析器）在 `--which`/失败信息里打印**命中哪条分支**（`BSIM_PACK` / 仓库 fallback /
PATH 命中文件）。不改解析优先级（67 已把 fallback 定为 deliberate exception），只让"我这次走的是哪条"
从沉默变成一句话。dev 与用户因此都能看见自己的分支，差异不再是隐形的。

### P1 · parity 表 + 门禁

`dev/README.md` 增一张表：**机制点 / dev 是否同形 / 允许差异 / 证据（可指回文件）**。
新 L0 门禁 `dev-parity`：

- 表在场且非空，每个机制点行都有证据栏；
- `dev` 文档里出现的安装 spec 形态必须在表里有对应行；
- `docs/guides/62` 的安装节与 README/手册同形（三行命令，不以 `link:` 开头）。

### P2 · 文档对齐

`62-plugin-authoring` 的安装节改成与 D92 一致：dev 用 `link:` 时**明确标注它只用于改代码即时生效**，
并写明"发版前必须用 tarball 走一遍"。`64-repo-hygiene` 的 overlays 行补一句"带 overlay 的绿不等于
产品绿，结论要重新采集"。

### 取舍

- **不消灭 P3/P5**（runtime、home、`--dsh`）：它们是 CI 与隔离的必要条件，登记为允许差异。
- **不追求 dev 与产品同名 profile 之外的更多一致**：本仓已经用同一个 `bizsim` 名字（不像姊妹仓那样
  有 `research` vs `deep-research` 的两套身份），这点保持。
- **不把 `fake-dsh` 算成 dev 通道**：它是测试替身，登记在"测试面"，避免用它的绿去替代真实安装证据。

## 验收标准

1. `bsim --which`（或 run 内 `./bin/bsim --which`）在 dev 与用户项目里分别打印命中的分支；两种输出都有测试。
2. `dev/README.md` 有 parity 表，至少覆盖 P1–P6 六行，每行有证据（文件路径 + 门禁或测试名）。
3. 新门禁 `dev-parity` 全绿；把 parity 表里任一行删掉、或把 `62` 的安装节改回 `link:` 开头时，
   门禁点名红。
4. `pnpm verify`、`pnpm test` 全绿；`docs/spec-trace.md` 有对应行（若产生行为需求）。

## Change map

- change_count: 1
- changes: dev-product-parity
- why_this_many: 唯一的可观察行为只有一处（run 内解析器的分支可见性），其余是文档与仓库门禁；
  它们共享同一条判据——"dev 绿必须能推出产品绿，差异要能对账"——拆开会让门禁先于事实建起来。
- not_split_because: parity 表、门禁、`--which` 三者互为证据；只做表不做门禁等于自述，
  只做门禁没有表就没有可对账的对象。
- landing_order: dev-product-parity

## 落地关联

- change: `dev-product-parity` (archived 2026-11-02)
