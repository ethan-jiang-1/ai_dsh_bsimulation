---
status: 已结
opened: 2026-11-12
type: Task
review: user
reviewed: 2026-11-21
reviewer: human:user
review_note: 0-change exploratory task closed per Exploratory exit: AC1..AC10 itemized in ## 落地关联; all spawned bugs (through BUG-183) fixed & archived; preventive classes graduated in 2026-11-21-preventive-single-owners and 2026-11-21-keyless-llm-replay
---

# Issue: 搬动与清扫的探索性测试：入口树、门禁输入与交付物

> 改卡：2026-11-17 ｜ 类型：Task ｜ 毕业：做 ｜ 可关闭：是
>
> **改卡结论/去向**：原卡 M1–M6 是 2026-11-15 为“测试树搬动”写的；11-16 的
> **入口树收敛**（`checks/ + probes/ + dev/` → `checks/ + probes/ + tools/`）和
> 11-17 的**清扫**，把风险换到了另一处。本卡自 Round 32 起按 N1–N4，Round 36 起加 N5：
> **搬动声称“没改行为”，清扫声称“只是跟随”；但门禁的输入路径、冻结层引用、
> 交付物和正文数字都可能没跟上。回归只能证明“跑过的套件通过”，不能证明
> “gate 还在扫有内容的树 / 交付物仍是对的那一份”**。产出仍是证据与
> `_backlog/bugs/` 卡；不改产品代码、不改契约、不改 vendor。
>
> **授权边界**：静态 / keyless / 真页面可自主；默认不跑 live，除非搬动触及
> 模型可见路径（`presets/` `scaffold/` `skills/`）且必须由模型行为回答。不修产品
> 代码；不把“搬动清单”当证据；不把“跑绿”当结论。
>
> **旧版本**：2026-11-12→17 的 run-settings 面与测试树搬动面（Round 1–31）
> 保留在本文件后半部 `## 历史（2026-11-12→17）`；旧文件名
> `2026-11-12-exploratory-run-settings.md` 自 2026-11-17 起改为
> `2026-11-17-exploratory-tree-move.md`。旧名不再使用；20 张归档 bug 卡的
> 指针在同一改动里跟随。

## 改卡说明（2026-11-17）

**为什么现在改。** 原卡的 M1–M6 已经把 2026-11-13→15 的测试树搬动审到
“已知缺口全部开卡、修复、归档”的程度；census、path-owned lane、精确 proof
title 也已落地。继续按 M1–M6 排 R32–R34，会重打已经钉住的面。

**为什么换成 N1–N4（Round 36 加 N5）。** 11-16 的 `054833c` 不是测试树搬动，而是**入口树收敛**：
110 个文件、`dev/`→`tools/dev/`、`checks/audit/`→`probes/analyze/`、
`checks/{backlog,openspec,build,evidence}`→`tools/{...}`、`checks/release/` 按
product 切开。它改的是 gate 的输入路径、脚本 depth、hooks path 和 pack 的
artifact window。11-17 的清扫又新增了 `surface` gate、扩了 `doc-maps`、修了
`docs-links` 的两个逃生口、把 checks lane 改成 path-owned，并重切了 0.5.6 的
artifact / source map。**这些都不是“跑一遍回归”能回答的**。

**这次改卡自身遵守搬动纪律：**

- 文件名改为 `2026-11-17-exploratory-tree-move.md`；20 张归档 bug 卡的
  `../../issues/...` 指针在同一改动里跟随。
- 旧轮原文不覆盖；M1–M6、Round 29–31、Round 1–28 原样保留在 `## 历史`。
- 不改任何产品代码、测试、契约；新结论只从提交树 / worktree / 临时副本取证。

## 问题与期望结果

搬动/清扫本身不是问题；问题是**地址变了，证据可能跟着变，而门禁仍绿**。
可复算的例子：

- 一个 gate 的 scan root 被 `git mv` 后没跟着改，`walk` 对不存在的目录返回空，
  gate 变成“对空树通过”；`054833c` 的 `dev-isolation` 已经发生过一次。
- `docs-links` 的 roots 少一个目录时 `exists` 直接 `continue`，不报错；
  一个被移走的 face root 可能从“链接检查”里消失。
- `surface` 的 redirect 只查“旧路径不存在、新路径存在”，不查新路径**是不是
  那个 entry 真正去的地方**；一个指向另一个存在文件的 redirect 仍绿。
- `surface` 的 ledger 覆盖来自冻结层的 backticked token；一个没有 frozen 引用的
  retired path 可以从 `RETIRED_PREFIXES` 和 redirect 表同时消失而无人发现。
- 47 个 policy suite 换了目录、8 个改成 `.spec.mjs`；census 只钉 path/lane/
  `test(` 数，不钉用例名。搬动可能改了用例名而计数不变。
- `verify:fast` 跳过 `pack-artifact`/`pack-install`；两步重切和 hook bypass 让
  “中间 commit 不可安装”成为正常状态，回归不会看这个窗口。
- 正文里的 suite / case / gate 数没有 gate；搬动会让三处数字互相不一致。

**最近搬动与清扫（committed）：**

| 波次 | commit | 动作 | 数量 | 当时声称 | 已有守卫 / 未覆盖 |
|---|---|---|---|---|---|
| 入口树收敛 | `054833c`（2026-11-16） | `dev/`→`tools/dev/`；`checks/audit/`→`probes/analyze/`；`checks/{backlog,openspec,build,evidence}`→`tools/`；`checks/release/` 按 product 切开 | 110 files | rename + depth + 四个 gate 输入；pack README 触发的 artifact 走两步重切 | root/dev-isolation/doc-maps/docs-links 已跟随；**未覆盖**：输入非空、redirect 内容、逐脚本 depth、两步窗口 |
| 测试家族 | `3896165`（2026-11-17） | `tests/checks` 47 个 policy suite → 10 个家族；8 个 docs/authority/conformance → `tests/contracts` 的 `.spec.mjs` | 55 files | no product behavior；census / README / proofs / SSOT 跟随 | census path/lane/`test(`；`checks-layout`；path-owned lane；**未覆盖**：用例名、8 个 `.spec` 的语义、proof 坐标 |
| 清扫：surface | `709f221` `f5ccc8e` `a944d34` `e591dfd` | 新 `surface` gate、exception 表、redirect ledger、tag-archive 回 judge、acceptance-setup 进 tools | ~20 files | 每个修复关一个洞 | `surface` 自己的负例覆盖一部分；**未覆盖**：空输入、redirect 内容、无 frozen 引用的 coverage |
| 清扫：地图 / 链接 / lane | `cc6090f` `691d1b5` `ac36657` `ee17ba6` | doc-maps 扩到 probes/tests；docs-links 的 glob 必须匹配、named root 不再相对；checks lane path-owned | ~15 files | 名字/路径跟随 | 新负例进了 suites；**未覆盖**：`_dist`、`snapshots`、正文数字、归档断链 |
| 交付 / artifact | `7532aa9` `5e7fa54` `89e53ae` `4158a41` | 0.5.6 重切；source-map 注册；release 事实门禁；hook bypass | ~10 files | record 跟 pack 走；source map 跟上 | `pack-artifact`/`pack-install`/`release`；**未覆盖**：`verify:fast` 盲区、`_dist` 手册、dev-home 指向 |

**静态预扫（2026-11-17，HEAD `89e53ae`；只跑了 `--list` 和静态 grep）：**

- live census **174 suites**（checks 50 / spec 76 / e2e 47 / entry 1），`--list` exit 0；
  [docs/testing.md](../../../docs/testing.md#L55) 写 172（49/75/47/1），
  [docs/evaluation.md](../../../docs/evaluation.md#L24) 写 173。
- 卡内旧 `168 files` 和“R31 的 10 张仍为 `修就绪`”已过期；`_backlog/bugs/` 无 live bug。
- `dev-isolation` 的 scan roots 没有“至少扫到一个文件”的断言；`docs-links` 的 roots
  缺失时直接跳过（见上）。
- `surface` 的 redirect 只查存在；`ledgerUseErrors` 只从冻结层 token 取覆盖。
- 这些是候选，不是判决；R32–R35 逐格给 confirmed / refuted / unverified。

**期望结果：** 对每一波搬动/清扫，在隔离 worktree 或临时副本里按 N1–N4（Round 36 起加 N5）逐面比较，
每格给 `confirmed / refuted / unverified`、证据坐标、bug 卡或观察。具体要回答：

1. 每个 gate 的每个路径输入是否存在且非空？删掉/清空一个输入，owner gate 是否红？
2. 被搬文件的用例名与数量是否不变（不是 `test(` 计数）？redirect 目标是否是真正的内容去向？
3. 新 gate 的负例是否覆盖空输入、错 redirect、无 frozen 引用的 coverage、docs 数字？
4. 交付物（tarball / manual / assembled surface / dev-home profile / source map）是否跟上了树？
5. 清扫是否留下 live 引用、归档断链或三处不一致的数字？
6. `verify:fast` 与 full `verify` 的盲区在哪里？两步重切窗口是否可被误用？

## 当前情况

- 取证基线：HEAD `89e53ae`（2026-11-17，release: re-cut 0.5.6 after the source-map
  registration）；工作树干净。
- 当前套件面（`node checks/test/run.mjs --list`，clean tree）：
  **174 files** = checks 50 / spec 76 / e2e 47 / entry 1；census 静态 `test(` 计数 1493。
- 当前 gate 面：`checks/gates/index.mjs` 的 `GATE_LIST` **21 gates**（含
  `surface`）；`pnpm verify` 含 `pack-artifact`/`pack-install`，`verify:fast` 跳过这两条。
- 已有的搬动/清扫守卫：

| 守卫 | 它保证什么 | 它不保证什么 |
|---|---|---|
| `checks/test/suite-census.json` + `suite-discovery` | 每个 suite 的 path / lane / 静态 `test(` 数与 baseline 一致 | 用例名；`test(` 计数相同但语义不同；census 本身可被 `pnpm test:census` 一次性重写 |
| `checks/test/lanes.mjs` | path-owned checks lane；orphan / ambiguous / spec-spawn 会红 | 文件内容语义；e2e 是否真的 spawn（只查静态 door） |
| `tests/contracts/checks-layout.spec.mjs` | tests/checks 的 family 目录、README map、flat/nested 形状 | suite 内用例名；8 个 contracts suite 的语义 |
| `tests/contracts/spec-trace.spec.mjs` | proof 路径存在、title 精确匹配、internal-helper 围栏 | 未被 trace 的 suite；跨 family 的同名 title 仍可能被 `includes` 骗过（已修，但要复核） |
| `checks/gates/surface.mjs` | 三个 face root 的 positioning / groups / exceptions / redirect 存在性与双向一致 | 空扫描；redirect 目标内容；无 frozen 引用的 coverage |
| `checks/gates/doc-maps.mjs` | 每个 MAP 的直接子项被点名；空 map 会红；stale dir token 会红 | 文件内容；map 之外的目录；`_dist`/`snapshots` |
| `checks/gates/docs-links.mjs` | live docs 的 Markdown link / inline path / glob / anchor；归档卡指针 | archive 正文（有意跳过）；`_dist`；正文数字 |
| `checks/release/*` + `pack-install` | tarball identity、artifact record、installed profile、assembled surface | `verify:fast` 的盲区；两步窗口；dev-home 的本地状态 |
| `tools/dev/env.sh` | `DSH_HOME` 强制到 `runtime/harness-home`；`core.hooksPath=tools/dev/hooks` | 老 clone 在 re-source 前会静默跑不到 hooks |

- 没有守卫：每个 gate 的“输入非空”普查；redirect 目标的内容身份；无 frozen 引用的
  retired path 覆盖；正文 suite/case/gate 数；`_dist/安装手册.md` 的 dead path；
  dev-home profile 的旧路径；`pnpm build:client` 的字节一致。

- 证据：Round 29–31 的 `runtime/tmp/explore/move-audit/`、`census-probe`、
  `spec-trace-probe` 等保留；本轮新证据落 `runtime/tmp/explore/tree-audit/`。

## 探索宪章（搬动 / 清扫 / runtime-dev 面，N1–N7）

| ID | 面 | 为什么低置信 | 首批入口 |
|---|---|---|---|
| **N1** | **gate 输入 / 空扫描** | 搬动最大的失败模式是输入指旧路径；`dev-isolation` 已发生过一次；新 gate 的输入仍是手写路径；没有“非空扫描”断言。 | [`root.mjs`](../../../checks/gates/root.mjs)、[`dev-isolation.mjs`](../../../checks/gates/dev-isolation.mjs)、[`doc-maps.mjs`](../../../checks/gates/doc-maps.mjs)、[`docs-links.mjs`](../../../checks/gates/docs-links.mjs)、[`surface.mjs`](../../../checks/gates/surface.mjs)、[`verify.mjs`](../../../checks/verify/verify.mjs) |
| **N2** | **搬动语义 / 用例集** | `054833c` 110 个文件、`3896165` 47+8 个 suite；census 只钉 path/lane/`test(` 数，不钉用例名；redirect 不钉内容；`spec-trace` 只覆盖被 trace 的 requirement。 | `git show -M`、JUnit、[`lanes.mjs`](../../../checks/test/lanes.mjs)、[`checks-layout.spec.mjs`](../../../tests/contracts/checks-layout.spec.mjs)、[`docs/spec-trace.md`](../../../docs/spec-trace.md) |
| **N3** | **契约 / 清扫残留** | `surface` gate 只有一天大；group/exception/redirect 三张表刚成型；`doc-maps` 刚扩；`docs-links` 刚修 glob/root；文档数字无人看。 | [`surface-contract.md`](../../../docs/surface-contract.md)、[`surface-redirects.md`](../../../docs/surface-redirects.md)、[`surface.test.mjs`](../../../tests/checks/gates/surface.test.mjs)、[`testing.md`](../../../docs/testing.md)、[`_dist/安装手册.md`](../../../_dist/安装手册.md) |
| **N4** | **交付 / 已安装态（DSH 特有）** | 交付单元是 tarball+profile+assembled surface，不是 repo 图；`verify:fast` 跳过 pack-artifact/pack-install；两步重切和 hook bypass 是真实操作。 | [`68-distribution`](../../../docs/guides/68-distribution.md)、[`67-dsh-pack-conformance`](../../../docs/guides/67-dsh-pack-conformance.md)、[`export-dist.mjs`](../../../tools/release/export-dist.mjs)、[`profile-smoke.mjs`](../../../checks/release/profile-smoke.mjs)、[`assembled.json`](../../../snapshots/surface/assembled.json)、`runtime/harness-home` |
| **N5** | **runtime / development-time 分离** | 发布 tarball 混入 166 KB client source 与 dev README；runtime 手册/错误信息引用 `_backlog`/`docs/design`/repo copy；run-local resolver 保留 repo fallback 且按 profile 顺序选 pack；`bsim start` 的 `.ts` 分支依赖 root devDependency `tsx`。 | [`packages/bizsim-pack/package.json`](../../../packages/bizsim-pack/package.json)、[`README`](../../../packages/bizsim-pack/README.md)、[`scaffold/AGENTS.md`](../../../packages/bizsim-pack/scaffold/AGENTS.md)、[`env.mjs`](../../../packages/bizsim-pack/scripts/bsim/env.mjs)、[`init.mjs`](../../../packages/bizsim-pack/src/lib/init.mjs)、`_dist/*.tgz` |
| **N6** | **低置信度 / 修复下一格** | 每个修复只钉住当时那个形状；empty/fenced section、dotfile glob、redirect 目标、flag 形状的 repo path 都可能是下一格。 | [`assessment.mjs`](../../../packages/bizsim-pack/src/lib/gates/assessment.mjs)、[`basis.mjs`](../../../packages/bizsim-pack/src/lib/gates/basis.mjs)、[`sources.mjs`](../../../packages/bizsim-pack/src/lib/gates/sources.mjs)、[`final.mjs`](../../../packages/bizsim-pack/src/lib/gates/final.mjs)、[`panel.mjs`](../../../packages/bizsim-pack/src/lib/gates/panel.mjs)、[`pack-id.mjs`](../../../packages/bizsim-pack/src/lib/pack-id.mjs)、[`terms.mjs`](../../../checks/terms.mjs)、[`surface.mjs`](../../../checks/gates/surface.mjs)、[`artifact.mjs`](../../../checks/release/artifact.mjs) |
| **N7** | **case lifecycle / cockpit read 边界** | export/import 的 tar/目录完整性、archive/restore 的 move-then-append、cockpit cases/projection 的降级错误都可能只钉了当时那个形状。 | [`case-export.mjs`](../../../packages/bizsim-pack/src/lib/case-export.mjs)、[`case-tar.mjs`](../../../packages/bizsim-pack/src/lib/case-tar.mjs)、[`case-archive.mjs`](../../../packages/bizsim-pack/src/lib/case-archive.mjs)、[`routes.mjs`](../../../packages/bizsim-pack/src/cockpit/routes.mjs)、[`cases.mjs`](../../../packages/bizsim-pack/src/cockpit/cases.mjs) |

**排除：**

- 修产品代码、改 contract / presets / scaffold / vendor；发现缺陷只开卡或记录。
- 回滚已经落地的搬动/清扫；本卡审的是副作用，不是决定。
- 把单次全绿写成“没有副作用”；把搬动清单写成证据；把窄套件绿写成全量绿。
- 默认不跑 live；只有 `presets/` `scaffold/` `skills/` 的搬动才考虑一次小预算。

## 方法（每轮固定，2026-11-18 版）

1. **选面 + 先写期望**：从 N1–N7 选一个面，先写 6–10 条可证伪假设与独立 oracle。
   假设一律写成“搬动/清扫应保持的行为”：`confirmed` = 保持，`refuted` = 出现副作用。
   oracle 只能是搬动 commit 的声明、contract 的公开承诺、用户可见路径、delivery
   contract，不拿实现当 oracle。
2. **建对照面**：
   - 搬动语义：`git worktree add --detach runtime/tmp/explore/tree-<sha>-{parent,child}`；
     `node_modules`、`vendor/dsh` 软链；记录两个 SHA。
   - gate 输入/契约：`fs.cpSync` 一份临时副本（排除 `node_modules`/`vendor`/`runtime`），
     直接调用 gate 函数；破坏只在副本里做。
3. **机械对照（keyless）**：
   - N1：抽出 `GATE_LIST`/`MAPS`/`ROOT_FACES`/`RETIRED_PREFIXES`/`PARITY_POINTS`/
     `package.json` scripts 的路径，逐项 `exists` + 非空；删/空一个输入，隔离调用 gate。
   - N2：`git show -M --numstat` + 逐 hunk allowlist；JUnit `classname` + `name`
     按完整路径映射，不按 basename；redirect 目标按 `git show -M` + 内容 hash 核对。
   - N3：`surface` / `doc-maps` / `docs-links` 的负例矩阵；正文数字 vs `--list` / `GATE_LIST`。
   - N4：full `pnpm verify`；临时副本试 `export-dist` 的 dirty/`--allow-dirty`；
     `pnpm build:client` + `git diff`；`bash tools/dev/gui.sh --check`；只读 dev-home。
4. **对抗夹具**：至少做六类最小破坏——藏一个 suite、改一个后缀、删一个 scan root、
   清空一个 map、把 redirect 指到一个存在但错的文件、把一条 proof 重锚到同名测试串。
   破坏只在 worktree/副本里做，跑完恢复；用 `git status -- tests/ checks/ tools/ probes/`
   确认主树干净。
5. **真实入口**：N1/N2/N3 用窄套件 / 直接 gate；N4 用 full `pnpm verify`（含
   `pack-install`）和 tarball install，不用 `link:` dev install 代替交付证据。
   记录 lane、file 数、case 数、耗时；不把“窄套件绿”写成“全量绿”。
6. **判决 + 证据**：每格给 `confirmed / refuted / unverified`（执行面另记 PASS / FAIL）。
   FAIL 立即开 `_backlog/bugs/` 卡：P0/P1 写 `## 本该红的检查`，修复写
   `- 永久回归: <file> :: <title>`；P2 至少写 `## 根因` / `## 修好判据`。观察标 owner。
7. **回填**：追加 `## Round N`，不覆盖旧结论；同步 `pnpm backlog:status`；记录
   commit、lane、file / test 计数与证据路径；本卡不改产品代码 / 测试 / 契约。
8. **合同复核（2026-11-18 加）**：每个 confirmed 候选先在卡里写 contract/spec/test
   坐标；合同说是文档行为/排除项/标准行为的，降为观察；加固默认 P3；不以张数为目标。

**证据落点：** `runtime/tmp/explore/tree-audit/`（gitignored，可复跑）
+ 卡内 Round；命令面记原文，文件面记路径 / SHA / 大小 / 哈希。证据 ≤ 8 MiB；
主工作树的并发改动不参与。

## 历史（2026-11-12→17）

> 以下为 2026-11-15 改卡原文与 Round 29–31、Round 1–28。文件名声明、
> “没有 census”、“R31 的 10 张仍为 修就绪”等已过期；保留原文，不回写。

### 改卡说明（2026-11-15）

**为什么现在改。** 原卡的 X1–X5 是 run-settings 面：存储/路由、设置界面、H0 创建/
绑定、设置→运行、契约/生命周期。Round 1–28 已经把该面打到“已知缺陷全部开卡、修复、
归档”的程度；剩余 B5 是合同语义（用户决定），不是探索能回答的问题。继续按原宪章
排轮只会重复证据。

**为什么换成搬动面。** 2026-11-13 以来，仓库的主要变更不是产品行为，而是文件地址：
测试后缀与目录、bug 卡编号、归档目录、README 地图。每波都写“无行为 delta / 只动
布局 / `skip_specs`”，验收多为“全量 `pnpm test` 绿 + 一两条变异控制”。这能证明
**跑过的**套件仍然通过，不能证明**同一个套件集合、同一组用例、同一车道、同一个
fixture**还在跑。搬动恰好是最容易让“绿”与“语义”脱钩的动作。

**这次改卡自身遵守搬动纪律：**

- 不改文件名，不改 20 张归档卡的引用；只改内容与标题。
- 不改任何产品代码、测试、契约；旧的 Round 1–28 原文保留，作为历史证据。
- 新结论只从 `git worktree` 的提交树取证，不引用并发会话的未提交工作树。

### 问题与期望结果

搬动本身不是问题；问题是搬动后**地址变了，行为可能跟着变，而门禁仍绿**。可复算的
例子：

- 一个套件被 `git mv` 到新目录，helper 的相对 import 从 `../helpers/` 变成
  `../../helpers/`；如果新位置恰好也有同名 helper，测试仍绿，但断言的对象换了。
- 一个 `.spec.mjs` 被顺手改成 `.e2e.mjs`，lane 从 66 变 65、e2e 从 48 变 49；
  runner 不要求 e2e 必须 spawn，`suite-discovery` 仍绿。
- 一个套件被漏搬（或改成非套件后缀），`--list` 少一个文件；`suite-discovery` 只断言
  `files.length > 100`，仍绿。
- 一个 `test(` 被删掉、改成 `test.skip`、或换掉断言，`test(` 计数可能不变；pending
  migration 的 AC6 只看这个计数。
- `docs/spec-trace.md` 的 proof 被“重锚”到另一个文件，只要那个文件里出现同名测试串，
  `spec-trace.spec.mjs` 的 `read(file).includes(testName)` 仍绿。

**最近搬动清单（committed）：**

| 波次 | commit | 搬动 | 数量 | 当时的内容变化 | 当时的验收 |
|---|---|---|---|---|---|
| 测试车道 | `84564c3`（2026-11-13） | `*.test.mjs` → `*.proc.test.mjs` | 53 renames | 声称 no content edits；实测 52 纯 + 1 行 | 窄红控制：spawn 进 unit / skip；无搬前搬后用例对照 |
| 测试后缀 | `18c818a`（2026-11-13） | `*.proc.test.mjs` → `*.spec` / `.e2e` / `.test.mjs` | 113 renames | 声称 no content edits；实测 110 纯 + 3 个改动 | 后缀 grammar + 一条 rename 红控制；`pnpm test` 153 files |
| bug 卡改号 | `6348fd4`（2026-11-14） | 日期 slug → `BUG-nnn-` | 59 renames | 卡片链接跟随 | 未跑 archive 引用检查（`docs-links` 跳过 archive） |
| lib 分组 | `18cd741`（2026-11-15） | `tests/lib` 六组 + `hitl` + `env` | 29 renames | 26 纯改名；3 个只改 import 深度 | 全量 `pnpm test` 168 / 1286 + `verify` 19 gates；无逐用例对照 |
| 归档移动 | `040cc17` `4865155` 等 | change/card → `archive/` | 每次 5–28 | frontmatter / 链接跟随 | `openspec:check` + archive index |
| **未落地，已作废** | `2026-11-15-test-tree-carrier-migration`（已归档） | `tests/checks` 53 → 7 家族、`contracts` 解散、carrier 升格 | 约 70 | 计划“不改语义”；阶段 0–2 从未开始，2026-11-16 强制归档 | **AC6 只数每个文件的 `test(` 数** |

**静态预扫（R30 输入）：** `84564c3` 的 53 个 rename 里 52 个 `0/0`，1 个 1 行改动（`surface.test.mjs` → `surface.proc.test.mjs`）；`18c818a` 的 113 个里 110 个 `0/0`，3 个改动（`surface.proc` → `surface.e2e` 1 行、`client-harness.test` → `.spec` 5 行、`doc-structure.test` → `.spec` 8 行）。这些改动是路径/断言名跟随还是语义变化，留给 R30 逐行判。

**期望结果：** 对每一波搬动，在隔离 worktree 取 parent 与 child，按 M1–M6 逐面比较，
每格给 `confirmed / refuted / unverified`、证据坐标、bug 卡或观察。具体要回答：

1. 套件集合与 lane 计数是否不变；
2. 每个被搬文件的用例名与数量是否不变（不是 `test(` 计数）；
3. 文件内容是否只允许路径行变化；
4. helper / fixture 是否解析到同一个真实文件；
5. 守卫在“搬回去 / 改后缀 / 藏一个套件 / 重锚 proof”时是否真的变红；
6. docs / spec-trace / 卡片引用是否全部指向存在的文件。

未跑的面逐条保留 owner；不写“没有副作用”。

### 当前情况

- 取证基线：`35a160d`（2026-11-15，本卡改卡前 HEAD）。工作树当时有另一会话的
  未提交 doc-map / README 改动（29 个文件，另有一个未跟踪的 doc-maps gate）；
  本卡所有对照取自提交树的 `git worktree`，不引用该工作树。
- 当前套件面（`node checks/test/run.mjs --list`，clean worktree）：
  **168 files** = checks 53 / spec 66 / e2e 48 / entry 1。
- 已有的搬动守卫：

  | 守卫 | 它保证什么 | 它不保证什么 |
  |---|---|---|
  | `tests/checks/test/suite-discovery.test.mjs` | 每个套件有唯一 lane；无 orphan / ambiguous；spec 不 spawn；checks 后缀正确 | 套件总数 / 集合；`files.length > 100`；e2e 是否真的 spawn |
  | `tests/contracts/doc-structure.spec.mjs` | `src/README` 六组、`tests/lib` 八目录、README 里的 suite 名 | 文件内容语义；用例名；搬动前后的用例集合 |
  | `tests/contracts/spec-trace.spec.mjs` | proof 路径存在；文件里含测试名；internal-helper 按 suite 名排除 | 同名测试串可能命中错文件；归档不查 |
  | `tests/checks/test/lane-ssot.test.mjs` | `schema.yaml` 写着 `tests/checks/test/lane-ssot.test.mjs` 与 lane 后缀 | 其他硬编码路径 |
  | `tests/contracts/client-harness.spec.mjs` | 5 个 `tests/contracts/cockpit-*.spec.mjs` 路径存在 | 移动这 5 个文件时的跟随 |
  | `checks/gates/docs-links.mjs` | live docs 的链接与 inline `tests/...` 路径 | archive（有意跳过）、`.md` 之外的引用 |
  | `checks/quality/coverage-gate.mjs` | 产品文件的 per-file uncovered 账本 | 测试文件移动；测试是否真的在跑 |

- 没有守卫：每文件用例数、lane 归历史、搬动前后 suite / case census、归档引用、
  同 basename 文件被对调。pending migration 的 AC6 是目前唯一一条“搬动不改语义”的
  验收，而它只数 `test(`。
- 证据（Round 29）：`runtime/tmp/explore/move-audit/`（README、JUnit、日志、比较脚本、
  两个探针）；对照树 `runtime/tmp/explore/move-parent`（`c812a1e`）与
  `move-head`（`35a160d`），gitignored，可复跑。

### 探索宪章（搬动面）

| ID | 面 | 为什么低置信 | 首批入口 |
|---|---|---|---|
| M1 | **发现 / 车道** | 没有 suite / case census；`files.length > 100`；后缀或 `tests/checks/` 边界一改，lane 静默变化；漏搬不红。 | [`checks/test/run.mjs`](../../../checks/test/run.mjs)、[`lanes.mjs`](../../../checks/test/lanes.mjs)、[`suite-discovery.test.mjs`](../../../tests/checks/test/suite-discovery.test.mjs)、[`package.json`](../../../package.json) |
| M2 | **被搬文件的语义** | 26/29 纯改名，3 个只改 import；没有逐用例名 / 数量的搬前搬后对照；AC6 只数 `test(`。 | `git show -M`、JUnit XML、[`tests/helpers`](../../../tests/helpers/README.md)、fixtures |
| M3 | **守卫 / 地图的咬合** | `doc-structure` 查名字与目录；`spec-trace` 用 `includes(testName)`；`doc-maps` 只查“每个子项被点名”。搬错时可能仍绿，或红在无关断言。 | [`doc-structure.spec.mjs`](../../../tests/contracts/doc-structure.spec.mjs)、[`spec-trace.spec.mjs`](../../../tests/contracts/spec-trace.spec.mjs)、[`lane-ssot.test.mjs`](../../../tests/checks/test/lane-ssot.test.mjs)、[`client-harness.spec.mjs`](../../../tests/contracts/client-harness.spec.mjs) |
| M4 | **引用 / 归档** | live docs 的上百处 inline 路径、59 张 bug 卡改号、archive 移动；`docs-links` 有意跳过 archive，归档引用不在任何门禁里。 | [`docs-links.mjs`](../../../checks/gates/docs-links.mjs)、[`_backlog/_archive`](../)、[`openspec/changes/archive`](../../../openspec/changes/archive/INDEX.md) |
| M5 | **命令 / 报表** | `test:<lane>` 选择、JUnit / lcov 目的地、`test:bilingual` 的 7 个显式路径、verify 的 gate 列表；搬动可能改变“跑了什么 / 报表写哪”而不红。 | [`package.json`](../../../package.json)、[`checks/test/run.mjs`](../../../checks/test/run.mjs)、[`checks/report/junit.mjs`](../../../checks/report/junit.mjs)、[`checks/verify`](../../../checks/verify/) |
| M6 | **下一波搬动** | `test-tree-carrier-migration` 约 70 个文件，AC6 只数 `test(`；阶段 1/2 会改 lane 边界、carrier 目录和 `contracts` 解散；没有 pre/post 基线。 | [migration 卡](../issues/2026-11-15-test-tree-carrier-migration.md)、[research 页](../research/2026-11-15-test-tree-carrier-mirror/README.md)、[audit 材料](../research/2026-11-15-test-tree-carrier-mirror/2026-11-15-test-tree-audit.md) |

**排除：**

- 修产品代码、改 contract / presets / scaffold / vendor；发现缺陷只开卡或记录。
- 回滚已经落地的搬动；本卡审的是副作用，不是搬动决定。
- 把单次全绿写成“没有副作用”；把搬动清单写成证据；把窄套件绿写成全量绿。
- 默认不跑 live 模型；只有 `presets/` `scaffold/` `skills/` 的搬动才考虑一次小预算。

### 方法（每轮固定）

1. **选面 + 先写期望**：从宪章选一个面，先写 6–10 条可证伪假设与独立 oracle。
   假设一律写成“搬动应保持的行为”：`confirmed` = 保持，`refuted` = 出现副作用。
   oracle 只能是搬动 commit 的声明、change 的验收、守卫的公开承诺、用户可见路径，
   不拿实现当 oracle。
2. **建对照树**：对要审的搬动 commit，在 `runtime/tmp/explore/move-<sha>` 用
   `git worktree add --detach` 取 parent 与 child；`node_modules`、`vendor/dsh`
   分别软链（注意 `vendor/dsh` 的链接在 `vendor/` 下，深度比 `node_modules` 多一级）。
   记录两个 SHA；不在主工作树做破坏。
3. **机械对照（keyless）**：`git show -M --numstat` 给出逐文件内容变化，allowlist
   只允许 0/0 或 import / 路径行；`node checks/test/run.mjs --list` 给 lane 计数；
   `--lane <lane>` 的 JUnit `classname` + `name` 给逐用例集合；`rg` 查引用；
   `spec-trace` / `docs-links` / coverage ledger 各自复跑。JUnit 按完整路径比较，
   不按 basename（`brief.e2e.mjs` 在两个目录同名）。
4. **对抗夹具**：至少做四种最小破坏——藏一个套件、改一个后缀、搬回一个文件、
   把一条 proof 重锚到同名测试串——看哪条守卫变红；不红就记缺口（观察或 bug 卡）。
   破坏只在对照树里做，跑完恢复，用 `git status -- tests/` 确认。
5. **真实入口**：在 parent 与 child 各跑 `node checks/test/run.mjs --lane <lane>`，
   至少覆盖被搬文件所在 lane；只有跨 lane 或 >10 个文件才跑全量 `pnpm test`。
   记录 lane、file 数、case 数、耗时；不把“窄套件绿”写成“全量绿”。
6. **判决 + 证据**：每格给 `confirmed / refuted / unverified`（执行面另记 PASS / FAIL）。
   FAIL 立即开 `_backlog/bugs/` 卡：P0/P1 写 `## 本该红的检查`，修复写
   `- 永久回归: <file> :: <title>`；P2 至少写 `## 根因` / `## 修好判据`。观察标 owner。
7. **回填**：追加 `## Round N`，不覆盖旧结论；同步 `pnpm backlog:status`；记录
   commit、lane、file / test 计数与证据路径；本卡不改产品代码 / 测试 / 契约。
8. **合同复核（2026-11-18 加）**：每个 confirmed 候选先在卡里写 contract/spec/test
   坐标；合同说是文档行为/排除项/标准行为的，降为观察；加固默认 P3；不以张数为目标。

**证据落点：** `runtime/tmp/explore/move-<sha>/` 与 `move-audit/`（gitignored，可复跑）
+ 卡内 Round；命令面记原文，文件面记路径 / SHA / 大小 / 哈希。证据 ≤ 8 MiB；
主工作树的并发改动不参与。

### Round 29（改卡 + 18cd741 的首轮对照）

**选面理由：** 原 run-settings 面已收口；`18cd741` 是最近一次已提交的测试树搬动，
29 个 rename 且带新组词汇，最适合先把“搬动面”的方法跑通。先做 M1/M2/M3 的最便宜
部分，不扩到 113/53 两波（R30）。

**本轮边界：** 只读 + keyless；用 `move-parent`（`c812a1e`）与 `move-head`
（`35a160d`）两棵 clean worktree；不跑 live；不改产品代码；主工作树的并发改动不参与。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R29-H1 | `18cd741` 不含产品 `.mjs` 改动，只有测试 / 文档 / 守卫 | change 的 `skip_specs` 与 design“不改任何 `packages/bizsim-pack/**/*.mjs`” | **confirmed** — `git diff --name-only 18cd741^ 18cd741 -- packages/bizsim-pack/src packages/bizsim-pack/scripts` = 0 |
| R29-H2 | 29 个被搬文件中，26 个字节不变，3 个只改 import 深度 | design“套件名、lane 后缀、断言内容不变：这是搬家，不是改写” | **confirmed** — `--numstat -M` 26×`0/0`；`env` / `egress` / `hitl` 各一行 `../../../` → `../../`，无测试体改动 |
| R29-H3 | 被搬套件的逐用例集合（名字与数量）不变 | AC6 的意图“搬动不改语义”；JUnit `classname` + `name` | **confirmed** — 18 个 spec + 11 个 e2e；按完整路径比较，`bad=0`；只有两个未搬的守卫套件（`doc-structure` / `spec-trace`）的断言名按设计变化 |
| R29-H4 | 搬动前后 lane 计数不变 | runner `--list` | **confirmed** — 两树均 checks 53 / spec 66 / e2e 48 / entry 1 |
| R29-H5 | 搬动后 spec / e2e 两条窄车道全绿 | 窄车道验收 | **confirmed** — spec 66 files（parent 9.1s / head 13.9s）、e2e 48 files（parent 67.4s / head 35.9s），均 exit 0 |
| R29-H6 | 藏掉一个套件会让守卫变红 | `suite-discovery` 的 live tree 检查 | **refuted** — 把 `tests/lib/run/run.spec.mjs` 改名为 `.hidden`，`suite-discovery` 仍 5 pass；`--list` 的 spec 从 66 降到 65；`files.length > 100` 兜不住。**观察，owner `tests/harness`** |
| R29-H7 | 改后缀会因 lane 变化让守卫变红 | lane grammar / `suite-discovery` | **refuted** — `tests/lib/method/md.spec.mjs` → `md.e2e.mjs` 后 `--list` 66/48 → 65/49，`suite-discovery` 仍 5 pass；e2e 不要求 spawn。**观察，owner `tests/harness`** |
| R29-H8 | pending migration 的 AC6（`test(` 计数）足以证明搬动不改语义 | migration 卡 AC6 | **refuted** — 计数看不见 lane、skip、用例名、断言体、helper 解析；H6/H7 就是“计数/后缀不变或微变但语义变”的反例 |
| R29-H9 | 归档卡指向 live 卡的链接在搬动后仍可解析 | `_backlog` 的归档约定；`docs-links` 对 archive 的例外 | **refuted** — 3 张归档卡（BUG-014 / BUG-022 / BUG-025）用 `../issues/...`，从 `_backlog/_archive/bugs/` 解析到不存在的 `_archive/issues/`；`docs-links` 有意跳过 archive，故无门禁发现。**观察，owner `docs`** |

**实跑：**

- `git worktree add --detach runtime/tmp/explore/move-parent c812a1e`；
  `... move-head 35a160d`；两树软链 `node_modules` 与 `vendor/dsh`。
- `node checks/test/run.mjs --list`：两树 lane 计数同上。
- `node checks/test/run.mjs --lane spec` / `--lane e2e`：两树均 exit 0；
  JUnit 落 `runtime/reports/test/junit-{spec,e2e}.xml`，复制到
  `runtime/tmp/explore/move-audit/`。
- `git show 18cd741 --diff-filter=R --name-status -M`：29 对 old→new；比较脚本按
  完整 classname 对齐。
- 探针（每次恢复，`git status -- tests/` 干净）：
  `mv tests/lib/run/run.spec.mjs{,.hidden}` → `suite-discovery` 5 pass、`--list`
  spec 65；恢复后 spec 66。
  另一探针：`mv tests/lib/method/md.spec.mjs tests/lib/method/md.e2e.mjs` →
  `--list` 65/49，`suite-discovery` 5 pass。

**关键输出（原文摘录）：**

```text
parent: checks 53 / spec 66 / e2e 48 / entry 1
head:   checks 53 / spec 66 / e2e 48 / entry 1
spec: 66 file(s) (spec=66) exit 0 (parent 9.1s, head 13.9s)
e2e:  48 file(s) (e2e=48) exit 0 (parent 67.4s, head 35.9s)
spec moved suites: 18, bad=0
e2e  moved suites: 11, bad=0
hidden suite: suite-discovery # pass 5 / # fail 0
suffix move: spec 65 / e2e 49, suite-discovery # pass 5 / # fail 0
```

**证据：** `runtime/tmp/explore/move-audit/`（README、4 份 JUnit、4 份日志、
`renames-18cd741.txt`、`round29-compare.py`、探针日志）；对照树
`move-parent` / `move-head`。

**未跑：** 113/53 两波的逐用例对照（R30）；归档引用的全量（R32；R29 已发现 3 张断链）；
`doc-structure` / `spec-trace` 的对抗变异（R31）；pending migration 的预演（R33）；
`pnpm test:checks` / `docs-links` 全跑（R32）。

### Round 30（setup / goal 邻面 + 搬动守卫：8 张卡）

**选面理由：** Round 29 在搬动面找到 3 个缺口（漏套件、改后缀、归档断链）；用户点名
`setup` / `goal` 的“静默自主”低置信面。本轮把同一方法用到三个最便宜的邻面：setup
的真实 CLI 写入、goal 的 keyless 合同、以及搬动守卫的“绿灯是否真的咬住”。

**本轮边界：** 只读 + keyless；setup 用 fake `dsh` / fake `HOME` 的标准部署夹具，不写
真实 `~/.dsh`；goal 只复核已有 `trace.spec.mjs` 的 keyless 合同，不开 live；不改产品
代码、测试、契约；所有探针在 `runtime/tmp/explore/`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R30-H1 | profile 名是 registry 的键：合法名字写入自己的记录，doctor 能读回 | deployment「Setup records an installed deployment」；`writeSetup` 的 merge 语义 | **refuted** → [BUG-076](../bugs/BUG-076-setup-proto-profile-loses-record.md)（`__proto__` 记录丢失，doctor 仍 PASS） |
| R30-H2 | setup 只记录它验证过的 CLI 路径 | deployment「verify the pack ... on disk ... CLI path」 | **refuted** → [BUG-077](../bugs/BUG-077-setup-records-missing-cli.md)（缺 `scripts/bsim/cli.mjs` 仍 exit 0） |
| R30-H3 | `DSH_HOME` 未设时，`init` 仍拒绝默认的 `~/.dsh` | deployment「explicit home, `BSIM_HOME`, `DSH_HOME`, then `~/.dsh`」+「outside `$DSH_HOME`」 | **refuted** → [BUG-078](../bugs/BUG-078-init-writes-default-global-home.md)（unset 时写入 `$HOME/.dsh/runs`；explicit 时拒绝） |
| R30-H4 | 丢一个套件会让 discovery 门变红 | `suite-discovery` 的 live tree；`docs/testing.md` 的套件选择 | **refuted** → [BUG-079](../bugs/BUG-079-suite-discovery-no-census.md)（藏 `run.spec.mjs`，5 pass，spec 66→65） |
| R30-H5 | 改一个后缀不会静默换 lane | `docs/testing.md`：`.e2e` spawns the product；`lanes.mjs` | **refuted** → [BUG-080](../bugs/BUG-080-lane-suffix-silent-change.md)（`md.spec`→`md.e2e`，66/48→65/49，5 pass） |
| R30-H6 | 搬动后 run-gates 的 internal-helper 围栏仍覆盖每个成员 | `spec-trace.spec.mjs` 的测试标题；`INTERNAL_HELPER_SUITES` | **refuted** → [BUG-081](../bugs/BUG-081-spec-trace-helper-fence-after-move.md)（`env` 搬到 `tests/cli` 后，proof 指向它仍 5 pass） |
| R30-H7 | 缺失的 mutant 套件是配置错误，不是 KILLED | `checks/mutants/run.mjs` 的「narrowest suite that should notice it」 | **refuted** → [BUG-082](../bugs/BUG-082-mutants-missing-suite-killed.md)（缺失路径仍 `1/1 killed`） |
| R30-H8 | 归档移动后，卡片的 live 指针仍可解析 | `_backlog/AGENTS.md` 归档约定 | **refuted** → [BUG-083](../bugs/BUG-083-archive-links-broken-after-move.md)（3 张 `../issues/` 断链；`docs-links` 跳过 archive） |
| R30-H9 | close/blocked 的 goal 合同拒绝 active，接受 complete/blocked | `tests/lib/evidence/trace.spec.mjs` 的 goal 用例；D116/D123 | **confirmed（keyless only）** — active/blocked/empty 均有命名用例；本轮未发现新 goal 缺陷，live 未跑 |

**实跑与证据：**

- setup 探针（fake `dsh` / fake `HOME`）：
  `runtime/tmp/explore/setup-hunt/proto-profile-probe.mjs`、
  `missing-cli-probe.mjs`、`global-init-probe.mjs`、`global-home-probe.mjs`；
  输出与退出码见卡内「复现」。
- 搬动探针：`runtime/tmp/explore/move-audit/`
  （`probe-hidden-*`、`probe-suffix-*`、`probe-spec-trace-env.log`、
  `probe-mutant-missing-suite.log`、`probe-archive-links.log`）。
- goal：只读 `tests/lib/evidence/trace.spec.mjs` 的 `trace gate requires a completed
  run goal at close`、`a blocked run with an active goal fails the trace gate` 等，
  未新增 live 证据。

**结果：** 8 个 confirmed（全部 P2），已直接开卡并置 `修就绪`、`fix: none`；本轮
未改产品代码、测试、契约。goal 面 keyless 合同完整，未找到第 9 个缺陷；不把“没找到”
写成“没有 goal bug”，live 仍标 owner。

**未跑：** goal 的 live 停/续跑轮（需要一次小预算会话）；R31 的四类守卫对抗矩阵；
R32 的 `6348fd4` 归档引用全量；R33 的 pending migration 预演。

### Round 31（复审 2026-11-16 修复波：10 张卡）

**选面理由：** 2026-11-16 的 8 个修复都已归档。修复本身是最低置信面：新守卫的边界
通常比它修的症状窄。本轮只打修复的“下一格”——configured home、setup preflight 的
其余 doctor 检查、census 的 test-case 维度、mutant 的 preflight/argv、archive 的
其他指针形状、proof 的身份，以及 `isGlobalHome` 的包含关系。

**本轮边界：** 只读 + keyless；setup 用 fake `dsh`/`HOME`；搬动/守卫探针在 clean
worktree；不跑 live；不改产品代码/测试/契约；探针在 `runtime/tmp/explore/hunt10/`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R31-H1 | 配置了自定义 `DSH_HOME` 时，默认 `~/.dsh` 仍被拒绝 | deployment「explicit home → `BSIM_HOME` → `DSH_HOME` → `~/.dsh`」+「outside `$DSH_HOME`」 | **refuted** → [BUG-084](../bugs/BUG-084-configured-home-leaves-global-unprotected.md)（`dshHomeRoots` 是 either/or） |
| R31-H2 | setup 不会记录 doctor 会因 preset skills 拒绝的部署 | deployment「verify the pack ... on disk」；doctor `skill-root` | **refuted** → [BUG-085](../bugs/BUG-085-setup-accepts-missing-presets.md)（setup 0，doctor FAIL skill-root） |
| R31-H3 | setup 不会记录 doctor 会因缺少 profile dependency 拒绝的部署 | deployment「pack in bundles and on disk」；doctor `pack-dependency` | **refuted** → [BUG-086](../bugs/BUG-086-setup-accepts-missing-dependency.md)（setup 0，doctor FAIL pack-dependency） |
| R31-H4 | census 固定的是“同一个套件+同一组用例”，不只是路径 | BUG-079 的 baseline 意图；migration AC6 的 `test(` 计数 | **refuted** → [BUG-087](../bugs/BUG-087-census-misses-test-cases.md)（删一个 test 块，8 pass，169 files） |
| R31-H5 | mutant preflight 拒绝任何非 suite 的 regular file | `checks/mutants/run.mjs` 的“narrowest suite”；lane grammar | **refuted** → [BUG-088](../bugs/BUG-088-mutant-suite-regular-file.md)（`tests/README.md` 仍 1/1 killed） |
| R31-H6 | archive pointer 检查覆盖 `../_archive/...` 的 pre-move 指针 | BUG-083 的 pre-move-depth 规则 | **refuted** → [BUG-089](../bugs/BUG-089-archive-pointer-double-archive.md)（3 张卡；`checkDocsLinks` 0 errors） |
| R31-H7 | proof 必须命名一个真实 test title，不是子串 | `spec-trace.spec.mjs` 的“names an existing test” | **refuted** → [BUG-090](../bugs/BUG-090-spec-trace-substring-proof.md)（`:: trace gate` 仍 6 pass） |
| R31-H8 | archive 的 inline card pointer 也被检查 | `_backlog/AGENTS.md` 的 archived-card pointer 规则 | **refuted** → [BUG-091](../bugs/BUG-091-archive-inline-card-pointers.md)（两处内联指针随目标归档而断；docs-links 0） |
| R31-H9 | 未知的 `--only` mutant id 是配置错误 | `--only` 的选择语义；BUG-082 的 config-error 先例 | **refuted** → [BUG-092](../bugs/BUG-092-mutant-unknown-only-green.md)（`--only M99` → `0/0 killed`，exit 0） |
| R31-H10 | `~/.dsh` 的后代也算 global home | deployment「Global home」+ 仓规「never write `~/.dsh`」 | **refuted** → [BUG-093](../bugs/BUG-093-nested-home-inside-global.md)（`~/.dsh/nested` setup exit 0） |

**实跑与证据：**

- setup：`runtime/tmp/explore/setup-hunt/configured-home-probe.mjs`、
  `setup-preflight-gaps.mjs`、`nested-global-home.mjs`；输出在
  `runtime/tmp/explore/hunt10/{configured-home,setup-preflight-gaps,nested-global-home}.log`。
- census：worktree `runtime/tmp/explore/census-probe`，删一个 test 块后
  `census-suite.log` / `census-discovery.log` / `census-list.log`。
- mutant：worktree `runtime/tmp/explore/mutants-head`，
  `mutant-nonsuite.log`（`tests/README.md` → KILLED）与
  `mutant-unknown-only.log`（`--only M99` → 0/0）。
- proof：worktree `runtime/tmp/explore/spec-trace-probe`，
  `spec-trace-substring.log`（6 pass）。
- archive：`archive-pointer-gaps.log` + `docs-links.log`（0 errors）。
- 所有探针后恢复；`git status -- tests/` 干净（worktree 的 `vendor` 不作为测试面）。

**结果：** 10 个 confirmed，全部 P2；已直接开卡并置 `修就绪`、`fix: none`。本轮
未改产品代码、测试、契约。goal 的 live 面仍未跑（R34）。

**未跑：** goal live 的 stop/续跑/blocked；pending migration 的预演；R32 的
`6348fd4` 全量归档引用；全量 `pnpm test`（本轮只跑窄探针）。

### 历史：run-settings 面（Round 1–28）

> 以下为原卡 2026-11-12 → 2026-11-13 的记录，保留原文与旧结论；不再排轮。
> 引用时按 Round 编号；原宪章 X1–X5 的 run-settings 面已收口，未决只剩 B5（见下）。

### 原问题与期望结果（run-settings，2026-11-12）

`run-settings` 波次在 2026-11-12 由三个 change 落地：`run-posture-contract`、
`run-start-at-h0`、`run-settings-surface`。三块都通过了当时的 keyless 门禁，也有一次 zh
界面的 live H0 建案，但**证据不是均匀的**：有的验收条目只做了页面截图，有的只做了
路由 happy path，有的写进了合同却没有消费者。刚修完已知问题不等于这个面已经可信。

具体地说，归档卡的验收表里这些条目没有实跑证据：

- **B3**：改一个值后输入框旁按钮文案跟着变（`设置 · 快`）。
- **B4**：页内没有语言选择，交付语言跟随界面（en 界面 → en 简报）。
- **B5**：H0 之后设置页只读；cockpit 简报仍只读。
- **A4**：自定义输入「两天内要结果」被映射到快/中速并复述。
- **A5**：创建后档位只读；再说「改快」时回答「要换档位请新建案件」，不改 state。
- **C2**：posture 随 `export/import` 保留；老 run 无 posture 仍绿。
- **X1**：`_run-settings.json` 的坏形状、并发、路径边界没有对抗夹具。

**期望结果：** 每轮只打一个面，先写 6–10 条可证伪假设与独立 oracle，再做 keyless /
真页面 / 小预算 live；每格给 `confirmed / refuted / unverified` 判决、证据坐标、
bug 卡或观察。不写「没有 bug」；未跑面逐条保留并标 owner。


### 原当前情况（run-settings，2026-11-12）

- 三个 change 已归档：
  [run-posture-contract](../../../openspec/changes/archive/2026-11-12-run-posture-contract/proposal.md)、
  [run-start-at-h0](../../../openspec/changes/archive/2026-11-12-run-start-at-h0/proposal.md)、
  [run-settings-surface](../../../openspec/changes/archive/2026-11-12-run-settings-surface/proposal.md)。
- 源卡已归档：
  [_archive/issues/2026-11-12-run-settings.md](../issues/2026-11-12-run-settings.md)；
  B3/B4/B5/A4/A5/C2 的原文在「验收标准」一节。
- 已知实跑：`pnpm test`（交付记录 1032 pass）、`pnpm verify:fast`（15 gates PASS）、
  `pnpm openspec:check`；`frame` gate 的 negative cases；`CURRENT.md` 的 posture 行；
  设置页 zh / en 两张真页面截图；一次 zh 界面 H0 → 建案 → 绑定
  （`case-east-china-dc`，`session_id` + `workingDirectory`，`cwdMismatch:false`）。
- R20 重估实跑（2026-11-13，HEAD `31a922d`）：`pnpm test:spec` 62 files / 472 pass /
  0 fail（3.2s）；覆盖率账本与面重估见 Round 20。全量 `pnpm test` 未在本轮跑。
- 已知未跑：上述 B3/B4/B5/A4/A5/C2；en 界面的 H0 建案；设置页值的持久化 + H0 消费；
  设置页会话切换；`export/import` 的 posture。
- 相邻未结卡：`2026-11-12-retire-new-case-form` 已经覆盖「旧表单入口」；本卡不重复它的
  范围，只在 X5 里确认它没有被这次探索误伤。其 change 已在探索期间归档：
  [retire-new-case-form](../../../openspec/changes/archive/2026-11-13-retire-new-case-form/proposal.md)。
- 开卡基线：HEAD `878826c`（Land the run settings surface and its posture contract），
  当时另有未提交的归档/文档修正（`_backlog` 归档移动、D119 链接、`start` skill 文案）。
  探索期间工作树还出现了 `retire-new-case-form` 的归档改动（非本卡产生）；本卡证据
  取自独立临时目录，不受这些改动影响。R20 时 HEAD `31a922d`，工作树干净；
  `_backlog/issues/` 只剩本卡，`_backlog/bugs/` 无 live bug，`openspec/changes` 无
  active change。


### 原探索宪章 X1–X5（run-settings）

| ID | 面 | 为什么低置信 | 首批入口 |
|---|---|---|---|
| X1 | **设置存储 / 路由**（`_run-settings.json`、`GET/POST /bizsim/run-settings`） | **R20 降级**：`run-settings.spec.mjs` 已有 10 条 writer/mapping 断言，route 的 400 / run-bundle / 缺 payload 在 `cockpit-cases.e2e.mjs`；`run-settings.mjs` 仅 2 行未覆盖。剩余风险是「回归时命名断言真的会红吗」，不是未知实现。 | [`run-settings.mjs`](../../../packages/bizsim-pack/src/lib/run-settings.mjs)、[`routes.mjs`](../../../packages/bizsim-pack/src/cockpit/routes.mjs)、[`run-settings.spec.mjs`](../../../tests/lib/run/run-settings.spec.mjs)、[`cockpit-cases.e2e.mjs`](../../../tests/lib/cockpit/cockpit-cases.e2e.mjs) |
| X2 | **设置界面 / 入口** | **R20 重开（证据衰减）**：B3 默认/保存已有 hook 断言（`cockpit-settings-client.spec.mjs:267`），但 live 截图早于 `e7acf7d` 的 `.mjs` 拆分；`client/settings.mjs` 是拆分后新增的 374 行 store（19 行未覆盖）。B5 仍是语义问题。 | [`surfaces/settings.mjs`](../../../packages/bizsim-pack/src/client/surfaces/settings.mjs)、[`settings.mjs`](../../../packages/bizsim-pack/src/client/settings.mjs)、[`registration.mjs`](../../../packages/bizsim-pack/src/client/registration.mjs)、[`cockpit-client.spec.mjs`](../../../tests/contracts/cockpit-client.spec.mjs) |
| X3 | **H0 创建 / 绑定** | **R20 维持**：`start` skill 自 `3669ffb`（04:20）后未变，Round 10 的 live H0 仍对 skill 有效；`surfaces/brief.mjs` 的 bind 轮询被 refactor 改过，由 hook 套件覆盖。未跑：同会话第二个 run、缺 `DSH_SESSION_ID`。 | [`start/SKILL.md`](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、[`surfaces/brief.mjs`](../../../packages/bizsim-pack/src/client/surfaces/brief.mjs)、[`cases.mjs`](../../../packages/bizsim-pack/src/cockpit/cases.mjs)、[`host/workspace.mjs`](../../../packages/bizsim-pack/src/host/workspace.mjs) |
| X4 | **设置 → 运行**（pace / evidence / output / language） | **R20 维持（最薄）**：`POSTURE_MAP` 与 `start` 文案已有 spec，A4/A5 的模型复述仍只能 live；assembled surface 只记 skill `description`、不记正文，不能替代 live。 | [`start/SKILL.md`](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、[`init.mjs`](../../../packages/bizsim-pack/src/lib/init.mjs)、[`state.mjs`](../../../packages/bizsim-pack/src/lib/state.mjs)、[`posture.mjs`](../../../packages/bizsim-pack/src/lib/posture.mjs) |
| X5 | **契约 / 生命周期 / 旧入口** | **R20 收口**：`posture.spec.mjs` 已覆盖 duplicate / unknown / out-of-enum；export/import、v10、旧路由 keyless 均 PASS。旧路由真页面不再必要（UI 已退役）。 | [`frame.mjs`](../../../packages/bizsim-pack/src/lib/gates/frame.mjs)、[`navigation.mjs`](../../../packages/bizsim-pack/src/lib/navigation.mjs)、[`retire-new-case-form` change](../../../openspec/changes/archive/2026-11-13-retire-new-case-form/proposal.md) |

**排除：**

- 修产品代码、改 contract / presets / scaffold / vendor；发现缺陷只开卡或记录。
- 重跑已经稳定的全量门禁（`pnpm verify` 的 pack-install 等）；只在需要的面抽样。
- 把单场 live 写成稳定；把未跑折成 PASS；把「页面能打开」当成「值能消费」。

### 原方法（每轮固定，2026-11-12）

1. **选面 + 先写期望**：从宪章选一个面，先写 6–10 条可证伪假设和独立 oracle；
   oracle 只能是归档验收 / design / D-line / 合同 / 用户可见承诺，不拿实现当 oracle。
2. **静态取证**：读代码、测试、probe、归档 change 的「未跑」、`checks/quality/
   coverage-baseline.json` 的 per-file `maxUncovered`；列出「测试只在固定夹具上
   成立」的判据。账本是选面的输入，不是 oracle。
3. **对抗夹具**：优先 keyless 真文件 / 真路由 / 真构造；每条关键断言做一次最小破坏，
   看现有 spec / 门禁是否真的会红。破坏在 `runtime/tmp/explore/mutant-tree` 的临时
   worktree 里做，不动产品树；跑 `pnpm test:<lane>`，不直接 `node --test`。
4. **真实入口**：按面选择 dev GUI 页面 probe、`pnpm test:<lane>` 的窄套件、或一次小预算
   live H0；live 只在必须回答模型行为时跑，用隔离 workspace / home；一次性模型轮优先
   `tools/dev/headless.sh`，页面证据仍用 dev GUI。
5. **判决 + 证据**：每格给 `confirmed / refuted / unverified`（执行面可另记
   PASS / FAIL）；FAIL 立刻开 `_backlog/bugs/` 卡（severity、复现、oracle 冲突、
   红→绿判据）；P0/P1 卡按 `bug-guard-loop` 写 `## 本该红的检查`，修复写
   `- 永久回归:`；观察标 owner。
6. **回填**：追加 `## Round N`，不覆盖旧结论；同步 `pnpm backlog:status`；记录
   lane + file/test 计数；不改产品代码。

**证据落点：** `runtime/tmp/explore/`（gitignored，可复跑）+ 卡内 Round + 需要的真页面
截图 / 会话 id；命令面记原文，文件面记路径 / 大小 / 哈希 / mtime。证据 ≤ 8 MiB。

### Round 1（X1 设置存储/路由 + X2 入口标签 + X4 语言/自定义映射）

**选面理由：** 这是最便宜、最容易复跑的一轮，且正好覆盖归档验收里证据最薄的几条：
设置存储的坏形状、入口按钮 B3、语言 B4、custom 的消费。X3 的 live H0 和 X5 的
export/import 留到下一轮，不在本轮用模型调用代替 keyless 证据。

**本轮边界：** 只跑 keyless + 静态；不开 live 模型；不改产品代码；不跑全量 `verify`。

**先写假设（结果列在跑后回填）：**

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R1-H1 | 未知 `pace/evidence/output` 会被**拒绝**或以可识别方式报错，而不是静默回落 `auto` | `run-settings-surface` task 1.2「validate and normalize」；route 返回值应能解释写入 | **refuted** — 200 + 回落 `auto`，不报错；按 normalize 语义可接受 |
| R1-H2 | `custom` 档在没有 `pace_text` 时不会被持久化（或被当作 `auto`），因为 H0 无法复述一个空要求 | 归档卡 B2「选自定义才出现输入框」+ A4「自定义输入被映射并复述」+ `start` skill「`custom` uses `pace_text` and must be echoed」 | **confirmed** — [BUG custom](../bugs/BUG-020-run-settings-custom-not-consumed.md) |
| R1-H3 | settings 文件损坏 / 不可读时，GET 不会把「损坏」伪装成「默认 auto」；至少与「从未设置」可区分 | 归档卡「数据只落两处」+ design「No existing file: defaults auto」只授权缺失，不授权损坏 | **confirmed（观察）** — 损坏/目录都读成默认 auto；design 只授权缺失，未判缺陷 |
| R1-H4 | 路由只接受真正的 workspace（或至少不会在任意目录创建 `runs/_run-settings.json`） | `run-settings-surface` design「bounded host route ... after `assertWorkspace`」；`workspaceOfInput` 的 workspace 语义 | **confirmed（观察）** — 普通目录被当 workspace，创建 `runs/_run-settings.json`；新项目可为空，未判缺陷 |
| R1-H5 | 两次并发 POST 不会留下半文件 / 临时文件，最终文件是其中一次完整写入 | task 1.2「atomic write」；`writeRunSettings` 的 rename 承诺 | **refuted** — 两次 200，最终完整，无 `.tmp` |
| R1-H6 | 带空格 / unicode / symlink 的 workspace 路径可读写，且不会写到链接外 | portability 规则；`assertWorkspace` / `canonicalPath` 先例 | **refuted** — 空格/unicode 读写通过、mode 600；symlink 写进真实目录 |
| R1-H7 | 设置入口按钮会反映当前档位（`设置 · 快`），而不是固定文案 | 归档卡 B3 原文 | **confirmed** — [BUG entry](../bugs/BUG-021-run-settings-entry-label-static.md) |
| R1-H8 | H0 建案会把界面语言写进 `state.language`（en 界面 → en 交付），而不是永远 `zh` | 归档卡 B4「交付语言跟随界面」；D118；旧 `createCase` 的 `language` 参数 | **confirmed** — [BUG language](../bugs/BUG-015-h0-run-language-not-following-ui.md) |
| R1-H9 | `evidence` / `output` 的 `custom` 与 `named_human` 在设置选项、posture 枚举、`start` skill 之间有确定的映射，不会出现「UI 可选、合同不可写」 | `run-settings.mjs` 的 `EVIDENCE_VALUES` / `OUTPUT_VALUES`；`posture.mjs` 的 `POSTURE_VALUES`；`start` skill 第 3 步 | **confirmed** — 与 H2 同一张 [BUG custom](../bugs/BUG-020-run-settings-custom-not-consumed.md) |

**首批入口：**

- 路由：`registerCockpitRoutes` 的 `/bizsim/run-settings`，用真 `Readable` 请求 + 假
  `res`，不启动 HTTP server。
- 存储：`readRunSettings` / `writeRunSettings` / `runSettingsPath`。
- 语言：`initRun`（无 `--language` / `--language en`）+ `deriveCompass` + `start/SKILL.md`。
- 入口标签：`surfaces/settings.mjs` + `registration.mjs` 的静态数据流。
- 证据脚本：`runtime/tmp/explore/round1-settings.mjs`（本轮创建）。

### Round 1 结果（2026-11-12）

**本轮结果：** X1 的存储/路由 + X2 的入口标签 + X4 的语言/自定义映射跑完；**3 张 BUG 卡**；
无产品代码改动。X2 的会话切换、B5 只读、X3 的 live H0、X5 的 export/import 仍未跑。

**实跑：**

- `node runtime/tmp/explore/round1-settings.mjs` → 结果落
  `runtime/tmp/explore/round1-results.json`；覆盖路由默认/坏形状/并发/路径/标签/语言/枚举。
- `node runtime/tmp/explore/repro-custom-posture.mjs` → 证明 `custom` 照抄进 posture 会让
  `frame` gate 红。
- `node packages/bizsim-pack/scripts/bsim/cli.mjs init ...`（不带 / 带 `--language en`）
  → `state.language` 分别为 `zh` / `en`。
- 静态：`start/SKILL.md:32` 的 `bsim init` 无 `--language`；
  `60-registration.js:154` 的 entries label 固定 `t('settings.entry')`；
  `run-settings.mjs:6` 与 `posture.mjs:9` 的枚举表不一致。

**关键输出（原文摘录）：**

```text
R1-H1b: POST invalid -> status=200 pace=auto pace_text="two days" evidence=auto output=auto
R1-H2: custom persisted with empty text — status=200 pace=custom pace_text=""
R1-H3: corrupt file reads as default auto — status=200 pace=auto updatedAt=null
R1-H5: both 200, complete final, no tmp — final=slow tmp=0
R1-H7: entry label is static; no pace/· data flow — entry=label: function () { return t('settings.entry'); }
R1-H8b: start skill omits --language — - `bsim init --workspace <workspace> --slug <slug> --bp <file> --type <resolved> --question "<question>"`
R1-H9a: evidence enums diverge — settings-only=["auto","custom"] posture-only=["named_human"]
R1-H9b: output enums diverge — settings-only=["auto","custom"] posture-only=[]
```

**额外发现（H 表外）：**

- **R1-X5 重复 `## Run posture` 表被忽略**：在合法 v11 frame 后追加第二张表（含
  `family: platform` / `evidence: magic`），`runGate('frame')` 仍绿；`parsePosture`
  只读第一张表。合同没有明文禁止第二张表，但「一个 frame 一个 posture」与
  「gate 能红在形状上」的方向不一致。记录为观察，owner `run-protocol`；是否升 bug
  由下一轮决定。
- **R1-X1 设置文件不进入 case 列表**：`/bizsim/cases` 对带 `_run-settings.json` 的
  workspace 返回 `runs=0`，`_*` 未被误读成 run；符合预期。
- **R1-H3 观察**：settings 文件损坏或本身是目录时，GET 都静默返回默认 auto；
  design 只说「无文件 → 默认」，未说损坏；是否要求数据诚实由 owner 决定。
- **R1-H4 观察**：`assertWorkspace` 允许普通目录（无 `runs/`、无 `.bizsim.json`），
  POST 会创建 `runs/_run-settings.json`。新项目目录可以是空的，所以本轮不判缺陷；
  但「bounded route」的边界写的是 workspace，而实际只校验「不是 run set / 不在 pack
  或 home 内」。

**本轮未跑（留待后续轮或 owner）：**

- X2：B3 改值后的真页面（静态已证没有数据流，仍需一张 after 截图）；B5 H0 后只读；
  会话切换时 `SettingsTab.workspace` 是否跟随（静态只看到 `useState` 初始化，
  需要真页面/槽位生命周期判断）。
- X3：live H0 的 stop 不建案、confirm 建案、`bsim session` 绑定、同会话第二个 run、
  `DSH_SESSION_ID` 缺失、`/bizsim/session/enter` 失败后的重试。
- X4：A4 自定义「两天内要结果」的 H0 复述；A5 创建后说「改快」不改 state；
  evidence/output `custom` 的真模型映射（本轮只证枚举不一致和 gate 负例）。
- X5：`export/import` 是否保留 posture；v10 老 run；旧创建路由/组件与新 H0 共存；
  `retire-new-case-form` 落地后的回归。

### Round 2（X1/X2/X3/X5 修复回归 + 新面）

**选面理由：** Round 1 修完后，最大的未知不再是原实现，而是**修复本身**：新的共享
settings store、locale handoff、workspace guard、binding 路径和 posture parser 都是
刚写的行为；同时 X3 的 live H0 仍未跑。本轮先用 keyless/静态把修复面打穿。

**本轮边界：** 只跑 keyless + 静态；不开 live 模型；本卡不改产品代码；缺陷修复走
单独的 change。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R2-H1 | 第二个 session 不能把已属于别人的 run 抢走 | cockpit spec「A run created by another session SHALL NOT be bound」；D119 | **confirmed** → [BUG binding](../bugs/BUG-022-session-binding-steals-run.md) |
| R2-H2 | run bundle / 文件系统根不能当 workspace | run-protocol「case only under `<workspace>/runs`」；D89/D90 | **confirmed** → [BUG workspace](../bugs/BUG-033-workspace-guard-accepts-run-bundle.md) |
| R2-H3 | 设置 POST 缺 `settings` 不能重置已有值 | cockpit「Run settings persist as one workspace file」 | **confirmed** → [BUG reset](../bugs/BUG-029-settings-post-missing-settings-resets.md) |
| R2-H4 | 设置写入失败不能留下 `.tmp` | 同一 requirement 的「write only that file」 | **confirmed** → [BUG temp](../bugs/BUG-032-settings-write-failure-leaves-temp.md) |
| R2-H5 | 延迟的 locale POST 不能覆盖后发的用户保存 | cockpit「A settings save preserves the locale」+ D120 | **confirmed** → [BUG race](../bugs/BUG-026-settings-locale-save-race.md) |
| R2-H6 | locale 写入失败要有有界重试，不能永远回退 zh | 归档卡 B4「交付语言跟随界面」；D120 | **confirmed** → [BUG retry](../bugs/BUG-027-settings-locale-write-failure-not-retried.md) |
| R2-H7 | 设置读取失败后要能恢复，不能永久不可用 | 归档卡 B2/B3 的可用性 | **confirmed** → [BUG read](../bugs/BUG-030-settings-read-failure-no-retry.md) |
| R2-H8 | cwd 清空后不能继续写旧 workspace | 设置页的 workspace 单一来源 | **confirmed** → [BUG stale](../bugs/BUG-031-settings-workspace-stale-after-session-clear.md) |
| R2-H9 | 第二张 Run posture 表必须让 frame gate 红 | run-protocol「exactly one table」 | **confirmed** → [BUG posture](../bugs/BUG-019-posture-duplicate-table-ignored.md) |
| R2-H10 | 非法 `--question` 必须在 run-set 写入前被拒 | deployment「A rejected init leaves the workspace unchanged」 | **confirmed** → [BUG question](../bugs/BUG-017-init-question-failure-leaves-run-set.md) |

**实跑：**

- `runtime/tmp/explore/round2-session-link.mjs`、`round2-enter-session.mjs`：修复前
  `stolen:true` / `bound:[run]`；修复后 owner 不变、route 返回 refusal。
- `runtime/tmp/explore/round2-route.mjs`：缺 `settings` 从 200 改 400；失败 rename
  无 `.tmp`；run bundle / `/` 被拒。
- `runtime/tmp/explore/round2-store.mjs`：locale/save 竞态、读失败不重试、cwd 清空
  stale；修复后由 `cockpit-settings-client.spec.mjs` 的 4 个新 hook 测试覆盖。
- `runtime/tmp/explore/round2-posture.mjs`：修复前 `{ok:true}`；修复后
  `Run posture appears more than once`。

**修复落点（10 个 confirmed，10 个已修）：**

| BUG | fix change | 状态 |
|---|---|---|
| binding steal | `session-binding-ownership` | 已应用，protected，待用户 review 后归档 |
| workspace guard | `workspace-guard` | archived |
| settings reset + temp | `settings-file-integrity` | archived（2 张卡同一 closeout） |
| locale race + retry + read retry + stale cwd | `settings-store-lifecycle` | archived（4 张卡同一 closeout） |
| duplicate posture | `posture-single-table` | archived |
| init question residue | `init-question-prestage` | archived |

**验证：** `pnpm test` 1106 pass / 0 fail；`pnpm verify:fast` 15 gates PASS；`pnpm openspec:check` PASS；两个 protected change 已归档（见 Round 19）。
新增的 `cockpit` / `run-protocol` requirement 的 spec-trace 行已补；两个 protected
change 已按用户授权的 closeout 归档。

**新发现但未立卡的观察：**

- settings 文件损坏/是目录仍静默读成默认 auto；本轮未改（上一轮已记录，设计只授权
  「无文件 → 默认」）。
- `settingsEntryLabel` 在「无缓存 + 读失败」时显示裸入口而不是 `未读取`；
  spec 只要求不声称档位，裸入口是合法 fallback，未升级为 BUG。
- 新增的 bounded retry 使用真实 timer；浏览器 live 的恢复时序仍待到 X2 真页面轮。

**未跑（下一轮）：** X3 live H0 的 stop / confirm / bind / 同会话重试；X5
`export/import` posture、v10 老 run、旧创建路由回归；X2 真页面 B3 after 截图、
B5 只读语义、真实会话切换。

### Round 3（X3 相邻：host auto-link 的 settle）

**选面理由：** Round 2 修了绑定 ownership，但 host auto-link 的**重试生命周期**还没打：
一个 session 在第一轮事件时没有 case，是否就被永久标记为 settled？

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R3-H1 | 第一轮无 case 的 session，在 H0 建案后仍能被 host auto-link 链接 | host-boundary「the host half binds a session」；D119 | **confirmed** → [BUG settle](../bugs/BUG-023-session-link-settles-before-case.md) |

**实跑：** `runtime/tmp/explore/round3-session-link-settle.mjs`：修复前
`session_id:null`（第一轮无 case 即 `settled`，后续建案不再尝试）；修复后
`session_id:"session-later-0001"`。

**修复：** `session-link-retry`（archived）——no-case 分支不再写 `settled`；后续
`session/event` 继续解析。成功链接/owner 拒绝行为不变；host-session-link 测试 +
`pnpm test` 1082 pass / `verify:fast` PASS。

**未跑：** 同 Round 2 的 live H0 / export-import / 真页面；本轮只做了 host 监听器的
keyless 回归。

### Round 4（X1 相邻：locale 不能被一次保存丢掉）

**选面理由：** Round 2 修了 locale 的写入/竞态，但「一次保存能不能把已经记录的
locale 擦掉」还没判。规范写得很硬：`no save may drop it`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R4-H1 | `locale: null` 或非法 locale 的保存不能覆盖已记录的 `en` | cockpit「Run settings persist as one workspace file」 | **confirmed** → [BUG locale-null](../bugs/BUG-028-settings-null-locale-drops-recorded.md) |

**实跑：** `writeRunSettings({locale:'en'})` → `writeRunSettings({pace:'fast',
locale:null})` 后读回 `locale:null`；路由同样 200 并丢值。

**修复：** `fix: direct` — 只有合法 `zh`/`en` 输入才覆盖，`null`/空/未知值保留已记录
locale；新增 writer 测试。`pnpm test` 1083 pass / 0 fail；`verify:fast` 15 gates PASS。

**未跑：** 同前，live / 真页面仍留待后续轮。

### Round 5（X2 相邻：locale 重试的版本）

**选面理由：** Round 4 修了「null 不能丢 locale」，但重试 timer 捕获旧 locale；
界面语言在重试等待中切换时，旧 timer 可能写回旧值。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R5-H1 | 旧 locale 的重试不能覆盖新 locale 的写入 | D120「the interface locale the client last observed」 | **confirmed** → [BUG retry-stale](../bugs/BUG-018-locale-retry-stale-after-switch.md) |

**实跑/修复：** 新增 hook 测试（en 写失败 → 切 zh → zh 也失败 → 放行）；修复前
最后一次成功 POST 为 en，修复后为 zh。`syncSettingsLocale` 记录 `localeWanted`，
切换时清旧 timer/计数，在旧请求落地后若 locale 已变则重新同步新 locale；timer
触发前再检查 `localeWanted`。`fix: direct`；`pnpm test` 1084 pass / 0 fail；
`verify:fast` 15 gates PASS。

**未跑：** live / 真页面仍待后续轮。

### Round 6（X3 相邻：客户端 bind 失败的恢复）

**选面理由：** host 侧的 bind 失败响应已被绑定守卫覆盖，但客户端如何对待一次
非 2xx 的 `/bizsim/session/enter` 还没判。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R6-H1 | bind 非 2xx 后不应永久保留 token，下一次投影轮询应能重试 | cockpit「The client binds the run created by its session」 | **confirmed** → [BUG bind-retry](../bugs/BUG-011-bind-failure-no-retry.md) |

**实跑/修复：** `Brief` 原来不检查 `response.ok`，非 2xx 仍 reload 且保留 `bindRef`
token；effect 只依赖 `failure.code`，轮询无法重跑。改为检查 `ok`、失败清 token，
并把依赖改为 failure 对象；新增 source contract 测试。`fix: direct`；
`pnpm test` 1085 pass / 0 fail；`verify:fast` 15 gates PASS。

**未跑：** live H0 / export-import / 真页面仍待后续轮。

### Round 7（X3 live H0 首次实跑）

**做法：** 用已有 dev GUI（3132，operator workspace）+ headless Chrome
（`--no-sandbox`）打开真实页面，贴 `tests/fixtures/bp/sample.md`，等 H0 卡出现。

**观察（真实页面）：**
- 页面在 `bizsim-operator-project` 新会话；设置入口显示 `设置 · 自动`，没有案件；
- Lead 加载 `start`，给出 H0 卡：决策问题、成功标准、硬约束、`自动 → 中速（stress_test）`、
  `family=underwriting / evidence=public_research / output=board_memo`；
- 语言明确写「工作区无语言记录，回落简体中文」；
- 选项为 `确认 / 修订 / 停`；H0 卡是 1/2 多问题卡（Round 8 完成提交）；
- `runs/` 在 H0 前仍只有 `case-east-china-dc`、`case-operator-1`，**没有新建 case**。

**证据：** `runtime/tmp/explore/live-h0/{after.json,h0.png,stop2.json,stop2.png}`；
`before/after` case 列表一致。页面是 dev GUI（full-access overlay），不是 release 证据。

**判决：** 没有新 bug；`A1` 的「H0 确认前不建案」得到一次真实页面观察；`停` 的提交
和 goal 生命周期见 Round 8。

**未跑：** H0 确认建案/绑定、export-import、真页面 B3/B5/会话切换。

### Round 8（X3 live：停的提交与 goal 生命周期）

**做法：** 重新打开同一 H0 会话，选 `停` → `下一题` → `提交`，再读 case 列表与 goal 状态。

**观察：**
- `runs/` 仍是 `case-east-china-dc`、`case-operator-1`，没有新 case；模型明确回复
  「没有建案、没有写任何文件、也没有抓取任何资料」；
- 但 goal 仍活跃：03:52–03:53 页面连续出现 3 次「继续执行目标」，模型反复检查
  workspace，最终 goal 变成「受阻的目标」，本次会话 297K tok。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R8-H1 | H0 停后 run goal 不应继续自动续跑 | `start` step 5、D116「publish 完成 / 硬停 blocked」 | **confirmed** → [BUG H0-goal](../bugs/BUG-016-h0-stop-leaves-goal-active.md) |

**修复：** `start` skill 第 5 步在 stop 时调用 `update_goal complete`（note
`H0 stopped; no case`），D123 修订 D116 的终止口径；skill contract 测试 +
`pnpm test` 1086 pass / `verify:fast` PASS。修复后的 live H0 停没有重跑（记录为未执行）。

**证据：** `runtime/tmp/explore/live-h0/{stop3.json,stop3.png,state.json}`；case
before/after 一致，`state.json` 含「继续执行目标」/「受阻的目标」。

### Round 9（X3 live：H0 确认建案 + bind 顺序）

**做法：** 新会话贴 sample BP，H0 选 `确认` → `提交`，等 case 目录出现后读 state /
frame / session log。

**观察：**
- 新建 `case-nordic-desk-dach`；state 最终 `phase: framed`、`session_id:
  session-a8e7b9fb-...`、`language: zh`、`run_type: stress_test`；frame 有合法
  `## Run posture`（family derived / evidence bp_only / output brief）。
- **但**：`start` 技能第 6 步的 `bsim session` 在 fresh session 上先失败：
  「has no working-directory/change; it is not yet bound」。模型自己读源码后发现
  要用 `working_directory` 工具把 cwd 切到 case，再 `./bin/bsim session .` 才成功。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R9-H1 | H0 建案路径按 `start` 技能即可完成 session 记录 | D119；`start` 第 6 步 | **confirmed** → [BUG bind-order](../bugs/BUG-014-h0-bind-needs-working-directory.md) |

**修复：** `h0-bind-order`（protected，D124）—— skill 在建案后先用
`working_directory` 工具切到 run，再 `bsim session`；attach proof / client bind 不变。
skill contract 测试 + `pnpm test` 1086 pass / `verify:fast` PASS。修复后的 fresh
live H0 在 Round 10 复跑通过。

**证据：** `runtime/tmp/explore/live-h0-confirm/result.json`；session log
`session-<redacted>`（seq 83/85 失败，113/115 切 cwd，
125 成功）。

### Round 10（X3 live 复跑：bind order 修复验证）

**做法：** 用 Alpine Robotics 的另一份 BP 新建会话，H0 确认建案，检查模型是否按新
skill 先切 working directory 再 bind。

**观察：**
- 新 case `case-alpine-robotics-de`；最终 `phase: framed`、`session_id` 有值、
  `language: zh`、`run_type: stress_test`；
- session log seq 117/119：`working_directory` 工具切到 case；
- seq 129：`./bin/bsim session . --id "$DSH_SESSION_ID"` 第一次成功；
- 模型不再读源码找恢复路径，按 skill 顺序一次完成。

**判决：** `h0-bind-order` 的 live 修复验证 **PASS**；没有新 bug。证据：
`runtime/tmp/explore/live-h0-confirm2/result.json` 与
`runtime/tmp/explore/live-h0-confirm2` 的截图/session log（id 已 redact）。

### Round 11（X2 真页面：B3 after）

**做法：** 复用 dev GUI，headless Chrome 打开新任务页，点 composer 的
`设置 · 自动`，在右栏选「快」，观察入口与 settings 文件。

**观察：**
- 点开后入口是 `设置 · 自动`；
- 选「快」后入口立即变为 **`设置 · 快`**；
- `_run-settings.json` 的 `pace` 变为 `fast`；
- 截图：`runtime/tmp/explore/live-b3/b3.png`；JSON：`live-b3/b3.json`。

**判决：** B3 的「改值后按钮文案跟着变」**live PASS**；没有新 bug。页面在 2.5s
时仍显示「保存中…」（locale 同步可能还在队列），但文件已 fast；B5 / 会话切换
仍未跑。

### Round 12（X5：export/import + v10）

**做法：** v11 case（language en + 合法 posture）export → import，比较 language 与
`## Run posture`；v10 case 去掉 posture 后跑 `frame` gate。

**结果：**
- imported `state.language = en`；
- posture 行 source/imported 完全相同；
- v10 无 posture：`runGate(frame)` **ok**，没有把老 run 当 v11。

**证据：** `runtime/tmp/explore/round12-x5.mjs` 输出。没有新 bug；X5 的
export/import + v10 面 **PASS**。旧创建路由/旧表单回归仍留待后续。

### Round 13（X3 live：修复后的停 + 设置消费）

**做法：** 新会话重新贴 sample BP，等 H0 卡，选 `停` → `提交`；检查 case 列表、
goal 状态和 H0 文案是否消费了 Round 11 写入的 `pace: fast`。

**观察：**
- `runs/` before/after 完全一致，没有新 case；
- 页面 goal 状态 **complete**，没有「继续执行目标」/「受阻的目标」；
- 模型回复「H0 · 已停止；没有建立案件、没有写 state、运行预算已关闭」，5m15s 完成；
- H0 文案写「快节奏、中文交付」——Round 11 的 live 设置被真实消费（settings→H0）。

**判决：** D123 的 live 修复 **PASS**；没有新 bug。证据：
`runtime/tmp/explore/live-h0-stop-afterfix/result.json` + `stop.png`。

### Round 14（宪章覆盖表 / 收口判断）

**本轮不新增代码或 bug**；只读复核 X1–X5 的证据与未跑面。

| 面 | 状态 | 证据 / 未跑 |
|---|---|---|
| X1 设置存储/路由 | **covered** | 缺 payload、temp、locale-null 等 7 个 bug 已修；corrupt file 仍是 observation |
| X2 设置 UI/入口 | **partial** | B3 live PASS；B5 只读语义是设计歧义（页面写 workspace 默认，不写 run），需用户定；会话切换只有 keyless 修复，无真页面切换 |
| X3 H0 创建/绑定 | **covered** | live stop（无 case、goal complete）、live confirm（case framed/session id）、bind-order live PASS；旧 `/cases/new` 路由未回归 |
| X4 设置→运行 | **partial** | locale fallback 与 `pace: fast` H0 消费 live；custom mapping 有测试；A5 post-create「改快」未 live |
| X5 契约/生命周期 | **covered** | duplicate posture、export/import posture/language、v10 gate 均 PASS；旧创建路由回归未跑 |

**结论：** 探索宪章的主要面已有结论；剩余是 **B5 语义（用户决定）**、**真页面会话
切换**、**旧创建路由回归**。没有「没有 bug」的结论；未跑面保留 owner。

### Round 15（X2 收尾：saving 状态）

**观察：** live B3 保存后 `_run-settings.json` 是 fast，入口是 `设置 · 快`，但页面
10s 后仍显示「保存中…」。用真实 bundle 的 hook harness 同时挂载 entry + tab，
点击 fast 后页面显示「已保存」，不出现「保存中」；因此没有把它升级成 BUG，留作
host 时序/队列观察。

**测试：** 新增 `a successful settings save clears the saving status`（entry + tab
同时挂载），`pnpm test` 1087 pass / 0 fail。

### Round 16（X2 会话切换 + X5 旧路由回归）

- 新增 hook 测试 `the settings page follows a session workspace switch`：cwd A → B，
  页面读取 B 的 settings 并显示「慢」；**PASS**。
- 旧 `/bizsim/cases/new` 路由：`node --test tests/lib/cockpit/new-case.e2e.mjs`
  **15 pass**；UI 退役后路由仍可用。
- `pnpm test`：**1088 pass / 0 fail**。
- 全局 `openspec:check` / `verify:fast` 仍因并发 session 的
  `closeout-evidence-gate` Delivery Record 为空而红；本卡的两个 active change
  单独验证 valid，没有改动那些文件。

没有新 bug；X2 会话切换和 X5 旧路由从 unverified 变为 keyless PASS。B5 语义仍
待用户决定。

### Round 17（X2 生命周期：卸载后的 locale 重试）

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R17-H1 | 设置组件卸载（listener 归零）后，locale 失败重试不应再写文件 | 设置页只对当前打开 workspace 生效；Round 5 的 bounded retry | **confirmed** → [BUG unmount-retry](../bugs/BUG-025-settings-locale-retry-after-unmount.md) |

**修复：** listener 归零时清 locale timer/count/`localeWanted`；timer 和
`syncSettingsLocale` 都检查 `listeners.length`。新增 unmount hook 测试；
`pnpm test` 1094 pass / 0 fail。累计 17 个 bug，15 archived，2 protected。

**全局门禁：** `openspec:check`/`verify:fast` 仍被并发 `closeout-evidence-gate`
的空 Delivery Record 阻塞；本卡 active change 单独 valid。

### Round 18（收口判断）

- 无新 bug；Round 17 的 unmount locale retry 已修复/归档，`pnpm test` **1094
  pass / 0 fail**。
- X2 会话切换、X5 旧路由均已 keyless PASS；X1/X3/X5 covered。
- 全局 `openspec:check` / `verify:fast` 仍被并发 `closeout-evidence-gate` 的空
  Delivery Record 阻塞；本卡两个 active change 单独 `openspec validate` valid。
- 只剩用户决定：B5 语义、两个 protected change review。没有新的高置信未跑面。

### Round 19（bug 收口）

- `session-binding-ownership` 与 `h0-bind-order` 已按 protected 流程归档；两张 P1
  bug 卡同 closeout 关闭。
- closeout review 发现并修复两个新缺陷：Cases 打开已绑定案件被 owner guard 拒绝
  → `session-open-view`（D125，read-only `mode: view`）；UTC 日期导致凌晨建卡/归档
  倒签 → `fix: direct`（`localDate`）。两张卡已归档。
- 最终证据：`pnpm test` **1106 pass / 0 fail**；`pnpm verify:fast` **15 gates
  PASS**；`pnpm openspec:check` PASS；`status-audit` PASS。
- 34 张 bug 卡全部 `已修`，`_backlog/bugs/` 已无 live bug；本卡剩余面只有 B5
  语义与未跑面，不再是 bug 阻塞。

### Round 20（基线重估：29 次提交后，探索面还剩什么）

**触发：** 本卡最后一轮写于 `0ff2e90`（Record the bug closeout on the exploratory
issue）；此后到 HEAD `31a922d` 共 **29 次提交**（从开卡基线 `878826c` 起算 42 次）。
其中 `e7acf7d`/`84564c3`/`18c818a`/`e55c5f6`/`e641e03`/`2be24e8`/`7d239c5`/`31a922d`
改的不是 run-settings 的行为，而是**证据的形状**：client 模块图、测试车道、覆盖率
账本、bug 卡字段、headless 入口。宪章里「为什么低置信」和「首批入口」因此需要
重估。结论是**收窄，不是扩面**：旧的实现 bug 面已被新的命名回归盖住，剩下的风险
集中在「重构后证据是否还成立」和「模型行为仍未 live」两处。

**本轮边界：** 只读代码/测试/账本 + 跑 `pnpm test:spec`；不改产品代码；不跑 live；
不新开面；不覆盖 Round 1–19 的旧结论。

### 取证：这 29 次提交改了什么

| 变化 | 坐标 | 对探索的影响 |
|---|---|---|
| client `parts/*.js` → `*.mjs`；`client.js` 变为生成物 | `e7acf7d`：删 `parts/54-surfaces-settings.js`，新增 `client/settings.mjs`（374 行），`surfaces/settings.mjs` / `surfaces/brief.mjs` 重命名 | X2/X3 的 `.js` 入口失效；Round 11 的 live 截图早于拆分。`client-modules.spec.mjs` 保证 `client.js` 是模块图的新鲜构建，hook 套件 import 真模块而不是 `new Function` 旧 bundle |
| 一条 runner + 四条车道 + 隔离 home + skip-is-red | `84564c3` / `18c818a` / `e55c5f6`：`pnpm test` → `checks/test/run.mjs`；`tests/checks/**/*.test.mjs` 之外的 `.test.mjs` 全部改后缀；`checks/test/preload.mjs` | 直接 `node --test tests/...` 不再是官方入口；证据命令应记 `pnpm test:<lane>`，直接跑只作窄复现。旧卡里的 `1088/1106 pass` 跨了车道口径，不能和新计数直接比 |
| 新的永久断言 | `tests/lib/run/run-settings.spec.mjs`（10 条：映射、空 custom、locale-null、atomic、legacy、skill 文案）；`tests/lib/run/posture.spec.mjs`（9 条：缺表、缺列、重复/未知/短行、placeholder、out-of-enum）；`cockpit-cases.e2e.mjs` 的 400 / run-bundle / 缺 payload | X1 的「只有一条 happy-path 路由测试」和 X5 的「duplicate posture 只是观察」前提都不再成立；R1/R2 的多数修复已有命名回归 |
| 按文件记 `maxUncovered` 的覆盖率账本 | `e641e03`：`checks/quality/coverage-baseline.json` | 选面第一次有了可复算输入：`run-settings.mjs` 2、`posture.mjs` 2、`routes.mjs` 46、`client/settings.mjs` 19、`registration.mjs` 19、`surfaces/settings.mjs` 6 |
| 新 P0/P1 bug 卡必须答 `## 本该红的检查`；修复写 `- 永久回归:` | `2be24e8`：`tools/backlog/templates/bug.md` + `checks/gates/openspec.mjs` | 本卡方法第 5 步已改；新 bug 卡不能再只写「复现 + oracle」 |
| 一次性 headless 入口挂 credential store | `31a922d`：`tools/dev/headless.sh` + `docs/guides/63-dev-environment.md` | 小预算 live 可走 headless（隔离 `DSH_HOME`），不必每次开 GUI；页面证据仍用 dev GUI |
| assembled surface 快照 | `7d239c5`：`snapshots/surface/assembled.json` 只记 preset/skill `description`、patch、inject、composition | 能证明「模型能看到哪些 skill」，**不能**证明 `start` 正文、H0 复述或映射；X4 仍要 live |

### 重估：五个面还剩什么

| 面 | 旧判据 | R20 事实 | 处置 |
|---|---|---|---|
| X1 存储/路由 | 只有 happy path，坏形状/并发/路径在夹具外 | 10 条 writer/mapping 断言 + route 的 400/run-bundle/缺 payload；`run-settings.mjs` 仅 2 行未覆盖 | **降级**：不再找新实现 bug；R21 只验这些断言在回归时真的会红 |
| X2 界面/入口 | B3/B5 没有消费者，会话切换未跑 | B3 默认/保存已有 hook 断言（`cockpit-settings-client.spec.mjs:267`），会话切换/清 cwd 也有；但 live 截图早于 refactor，`client/settings.mjs` 是新代码 | **重开（证据衰减）**：B5 仍待用户；refactor 后补一次真页面（R22）；R21 把 store 的生命周期断言纳入回归 |
| X3 H0 创建/绑定 | stop/重试/多 run/缺 env/绑定失败都不在夹具上 | `start` skill 自 `3669ffb`（04:20）后未变，Round 10 的 live 仍对 skill 有效；host 侧 ownership/settle 有命名回归；`surfaces/brief.mjs` 轮询被 refactor 改过，由 hook 覆盖 | **维持**：不重跑 live H0；补「同会话第二个 run」「缺 `DSH_SESSION_ID`」的 keyless 断言 |
| X4 设置→运行 | 设置由模型读，A4/A5 未 live | `POSTURE_MAP` 与 `start` 文案有 spec；assembled surface 不记正文；A5「改快」、custom 复述、en H0 仍无 live | **维持（最薄）**：一次 headless 小预算 live（R23）；跑不了就标 owner 关闭 |
| X5 契约/生命周期 | duplicate posture、export/import、v10、旧路由 | `posture.spec.mjs` 9 条覆盖 duplicate/unknown/out-of-enum；export/import、v10、旧路由 keyless 均 PASS；旧路由 UI 已退役 | **收口**：旧路由真页面不再必要；X5 不再排轮 |

### R20 实跑

- `pnpm test:spec` → **62 files / 472 pass / 0 fail / 3.2s**（2026-11-13，HEAD
  `31a922d`）。这是 spec 车道，不等于全量 `pnpm test`；全量未跑。
- 静态：`grep -c '^test('` = `run-settings.spec.mjs` 10、`posture.spec.mjs` 9、
  `cockpit-settings-client.spec.mjs` 15；覆盖率账本取上面的值。
- 工作树：干净；`_backlog/issues/` 只剩本卡；`_backlog/bugs/` 只有 README；
  `openspec/changes` 无 active change。

### R20 未跑（明确留待）

- 变异回归（R21）：没有逐个撤回修复验证「命名断言会红」。
- 真页面（R22）：refactor 后的 B3 after、B5、会话切换未重新截图。
- live（R23）：A5、custom 复述、en H0 未跑；`tools/dev/headless.sh` 未在本卡实跑过。
- 全量 `pnpm test` / `pnpm verify`：本轮只跑 spec 车道，不声称全量绿。

### 对宪章/方法做的修改

- 宪章表的 X1–X5「为什么低置信」改为 R20 事实；X2/X3 的 `.js` 标签改为 `.mjs`
  并补 `client/settings.mjs`。旧轮结论保留，不改写。
- 方法第 2 步加入覆盖率账本；第 3 步把「最小破坏」固定到
  `runtime/tmp/explore/mutant-tree` 临时 worktree，并规定走 `pnpm test:<lane>`；
  第 4 步把一次性 live 的首选入口改为 `tools/dev/headless.sh`；第 5 步加入
  `## 本该红的检查` / `- 永久回归:`；第 6 步要求记录 lane + file/test 计数。
- 未新增 X6：`surfaces/cases.mjs`（347 行未覆盖）、`store.mjs`（211）、
  `surfaces/brief.mjs`（146）是真实缺口，但属于 Cases/投影面，按 S3 不塞进本卡。

### 调整后的剩余轮次（最多 3 轮）

1. **R21（keyless，先跑）· 回归守护**：在临时 worktree 里逐个撤回 R1 的 3 个 + R2
   的 10 个修复（custom、entry label、language；binding steal、workspace guard、
   settings reset/temp、locale race/retry/read/stale、duplicate posture、init
   question），跑命名断言：
   `host-workspace.spec.mjs:61`、`cockpit-cases.e2e.mjs:371/385`、
   `run-settings.spec.mjs:121`、`cockpit-settings-client.spec.mjs:267-503`、
   `posture.spec.mjs:76`、`case-creation.e2e.mjs:48`；unmount（R17）与 bind-order
   （R9）另跑各自的 hook/skill 断言。不红就开 P2 bug 卡，
   `## 本该红的检查` 写那条断言；全红则 R21 无新 bug。
2. **R22（真页面，B5 决定后）· 重构后入口**：`设置 · 自动` → 改「快」→
   `设置 · 快`；会话切换；B5 的只读语义按用户口径验。旧 `/cases/new` 只在仍被
   广告时回归，否则不排。
3. **R23（live，可选）· 模型消费**：`tools/dev/headless.sh` 一次小预算，验 A5「改快」不改
   state、custom「两天内要结果」被复述、en H0 交付语言；每项一轮，失败即停、开卡；
   跑不了就逐项标 owner。
4. **停**：R21 无「不咬」的断言且 B5 有答案后，按 `已结 --review` 收口；不再新增
   产品面。

### Round 21（回归守护：15 个变异，1 条测试空转）

**做法：** 在 `runtime/tmp/explore/mutant-tree`（`git worktree` at HEAD `31a922d`，
`node_modules` 与 `vendor/dsh` 软链）里逐个撤回修复，跑命名断言
（`node --test --test-name-pattern`；脚本 `round21-guards.mjs` + `round21-refine.mjs`）。
每次只改一层，跑完恢复；产品树未动。

**覆盖：** 15 个变异 = R1 的 3 个 + R2 的 10 个 + R4 locale-null + R17 unmount。
R9 bind-order 没有纳入本轮。

**结果：**

| 变异 | 修复 | 首轮 | 修正后 |
|---|---|---|---|
| M1 custom 空值 | R1 | red | — |
| M2 入口标签 | R1 | red | — |
| M3 交付语言 | R1 | red | — |
| M4 binding 抢占 | R2 | red | — |
| M5 run bundle 当 workspace | R2 | GREEN（打错层） | red（改打 `state.json` 层） |
| M6 缺 settings 的 POST | R2 | red | — |
| M7 写入失败留 `.tmp` | R2 | red | — |
| M8 null locale 覆盖 | R4 | red | — |
| M9 读失败重试 | R2 | red | — |
| M10 locale 写失败重试 | R2 | GREEN | 冗余路径，行为仍覆盖 |
| M11 卸载后不重试 | R17 | GREEN | **仍 GREEN → 真缺口** |
| M12 cwd 清空 | R2 | red | — |
| M13 用户保存竞态 | R2 | red | — |
| M14 重复 posture 表 | R2 | red | — |
| M15 非法 question | R2 | GREEN（双层校验） | red（撤掉 CLI + initRun 两层） |

**判决：** 15 个变异里 **13 个在正确的层变红**；M10 是冗余重试路径，行为仍被
effect 覆盖，未升级为卡；M11 的命名测试是**空转**——卸载前 effect 已完成了第二次
POST（`MOUNTED_POSTS 2`），把 cleanup 撤掉后仍 1 pass，说明永久回归没有咬住 Round 17
的修复。已开 [BUG unmount-test](../bugs/BUG-050-unmount-locale-retry-test-not-biting.md)
（P2，`修就绪`，test-only）。

**证据：**

- `runtime/tmp/explore/round21-guards.mjs` → `round21-results.json`（15 行）；
- `runtime/tmp/explore/round21-refine.mjs` → `round21-refine.json`（M5b/M11b/M15b）；
- 单层 M11d：只撤 cleanup，测试仍 green；加 `console.error('MOUNTED_POSTS', ...)`
  可见 `dispose()` 前已有 2 次 POST。
- `mutant-tree` 保留，可复跑；`node --test` 是窄复现，不是全量车道。

**未跑：** R9 bind-order 的 skill/host 断言未变异；R22 真页面、R23 live 仍未跑。

### Round 22（客户端：真 bundle + 真路由，3 张卡）

**选面理由：** client 覆盖率仍然最薄（`surfaces/cases.mjs` 8%、`store.mjs` 17%、
`surfaces/brief.mjs` 55%），而 `.mjs` 拆分后真实 locale/链接/打开路径都跨
client→host 两层。本轮用真 `loadBundle` + `hooksRuntime` + 真实 handler，不跑 live。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R22-H1 | Cases 打开会把 `runPath` 与 `view` 传到 `/bizsim/session/enter` | cockpit spec「session-open-view」；D125；Cases 的 `openSelected` 三参调用 | **confirmed** → [BUG cases-open](../bugs/BUG-038-cases-open-drops-run-path.md) |
| R22-H2 | 客户端从 DSH locale 快照读到的 id 等于真实 active locale | `LocaleSnapshot {active,...}`（vendor）；cockpit spec:517-521 | **confirmed** → [BUG locale](../bugs/BUG-043-locale-snapshot-id-shape.md) |
| R22-H3 | loaded Brief / Decision / Process 的 FINAL 链接都通过 session 指向 bound run | cockpit spec:54/289；双 run workspace | **confirmed** → [BUG final-link](../bugs/BUG-042-final-link-drops-session.md)（三处都丢 session） |
| R22-H4 | 同一 workspace 的多个 CaseCard 有唯一 key 且 busy 不串 | React list key 契约；cockpit spec:205-210 | **confirmed（P3 观察，未开卡）** — 两卡 key 都是 `w1`；点一个两条都 busy/“Opening…”；owner `client` |
| R22-H5 | Cases 的 `current` 标记能命中当前 run | 代码语义 | **confirmed（P3 观察，未开卡）** — 比较 `row.path`（run）与 session workspace cwd，Current 标签/排序不触发；owner `client` |
| R22-H6 | 设置读在途时保存会把 `loading` 卡住 | 设置页可用性 | **refuted** — `settings` 已非空，页面不走 skeleton；不 material |
| R22-H7 | 最后一个 subscriber 离开后不再轮询 | store 生命周期 | **confirmed（P3 观察，未开卡）** — unsubscribe 后 4.3s 内 3 次 fetch，timer 仍 armed；owner `store` |
| R22-H8 | Process 页即使 `not_ready` 也展示已取到的 phase/gates | cockpit spec:289/320 | **confirmed（P3 观察，未开卡）** — `detail=process` 已 fetch，但页面先返回 not_ready box，phase `intake`/`check:intake` 不显示；owner `client/process` |
| R22-H9 | run-set 拒绝面板能同时命名 run set 与父目录 | cockpit spec:370-377/384-388 | **confirmed（P3 观察，未开卡）** — store 只保留 `{code,status}`，丢 `failure.workspace`，面板不命名任何目录；owner `client/store` |

**实跑：** `runtime/tmp/explore/round22-open-case.mjs`：
`case cards: 2 / sessionsCreated [{workspaceId:'w1'}] / enter calls: 0`；
`runtime/tmp/explore/audit-client/repro-locale.mjs`：en 快照 → POST `locale:"zh"`、
时间“前天”；`repro-final-link.mjs`：Brief/Process/**Decision** href 都用 workspace →
真实 handler 404，只有显式传 sessionId 才 200；`repro-cases-keys.mjs`：keys
`[w1,w1]`、busy `[case-a=true, case-b=true]`；`repro-poll-leak.mjs`：unsubscribe
后 3 次 fetch、timer armed；`repro-process-not-ready.mjs`：已 fetch detail 但
`intake`/`check:intake` 不可见；`repro-run-set-workspace.mjs`：失败对象只有
`{code,status}`，父目录/run-set 路径都不在可见文本里。

**未跑：** 真页面（R22 的浏览器形态）；H22-H4/H5/H7/H8/H9 只做了 hook/路由级复现。

### Round 23（host/CLI 拒绝边界：4 张卡 + 1 观察）

**选面理由：** 2026-11-13 的 init/adopt/setup 修复都只覆盖了 happy path；拒绝路径的
“不写、不留、不越界”是共享边界，最容易被新入口绕过。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R23-H1 | 拒绝的 `/cases/new` 不改 workspace | deployment「rejected init leaves unchanged」；route 注释 | **confirmed** → [BUG create-case residue](../bugs/BUG-041-create-case-refusal-residue.md)（非法 question 留 `runs/`；重复 slug 留 `.claim`） |
| R23-H2 | `bsim adopt` 拒绝 pack 内的 workspace | deployment「Case data stays outside the pack」 | **confirmed** → [BUG adopt-pack](../bugs/BUG-034-adopt-accepts-pack-root.md) |
| R23-H3 | 失败的 adopt 不在空 workspace 留 run set | adopt 注释「must not add `.gitignore`」 | **confirmed** → [BUG adopt-residue](../bugs/BUG-035-adopt-failure-leaves-run-set.md) |
| R23-H4 | `setup --create` 在受保护根校验之后才建目录 | deployment setup 边界 | **confirmed** → [BUG setup-create](../bugs/BUG-048-setup-create-before-guard.md) |
| R23-H5 | `bsim init` 的 BP 不可读也在建 run set 前失败 | deployment「rejected init leaves unchanged」 | **confirmed（观察，未开卡）** — `chmod 000 bp` 后留 `runs/.bizsim.json`/`.gitignore`；owner `deployment` |

**实跑：** `/cases/new` 非法 question：400 + `['runs']` + `['.gitignore']`；重复 slug：
`.new-dup.claim` 残留且 pid 存活；adopt 到 pack 副本：exit 0 + `<pack>/runs/case-src`；
adopt 源含 `.bsim.lock`：exit 2 + `dst/runs/.gitignore`；setup `--create` 到 home 内：
exit 2 + `home/project` 存在。

**未跑：** Windows 路径（`normalizePath` 只剥 `/`）仍是 portability 观察，未开卡。

### Round 24（run 生命周期 / gates：7 张卡 + 2 观察）

**选面理由：** 最近一系列 change 改了 candidate set、H2 phase、publish、posture 与
PEV lane；这些 gate 的负例最容易只测“错误 phase”，漏掉“正确 phase 的错误路径”。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R24-H1 | 2–3 成员候选集能 advance 到 validated 并记录 H2 | run-protocol:258/275/331 | **confirmed** → [BUG candidate-set](../bugs/BUG-037-candidate-set-never-validates.md)（P1） |
| R24-H2 | 候选路线 H2 只在 validated 被接受 | run-protocol:331/369-371 | **confirmed** → [BUG H2-before](../bugs/BUG-036-candidate-h2-before-validation.md) |
| R24-H3 | 已 publish 的 run 不会被再次 advance 降级 | run-protocol:661-687；D14 | **confirmed** → [BUG published-demote](../bugs/BUG-046-published-run-demoted-by-advance.md) |
| R24-H4 | 一个 frame 恰好一张 posture 表 | run-protocol:1325-1330/1354-1358 | **confirmed** → [BUG posture-table](../bugs/BUG-045-posture-duplicate-table-accepted.md)（同 heading 第二张表被忽略） |
| R24-H5 | `/bizsim/cases` 对坏 bundle 降级而不是抛 | cockpit「no 500」；cases home | **confirmed** → [BUG cases-throw](../bugs/BUG-040-cases-route-throws-on-bad-ledger.md) |
| R24-H6 | doctor `--json`/run-set 报真实检查对象 | doctor 输出契约 | **confirmed（观察，未开卡）** — `--json --port 59999` 仍报 3132；`runs` 是文件时 run-set 假 PASS |
| R24-H7 | custom 文本要么完整保存、要么显式拒绝，不静默截断 | cockpit:483-499/524-540 | **confirmed** → [BUG settings-truncate](../bugs/BUG-047-settings-custom-text-truncated.md) |
| R24-H8 | 候选 PEV-C lane 出现在 projection/process | cockpit:265/306-313；run-protocol:256-260 | **confirmed** → [BUG pevc-invisible](../bugs/BUG-044-pevc-lane-invisible.md) |

**实跑：** `repro-set-validated.mjs`：PEV 绿但 `advance validated` exit 2
`plan gate needs an active candidate`；`repro-h2-before-validation.mjs`：
reviewed + candidates → H2 exit 0 + `DEC-005` reviewed 行；`repro-published-readvance.mjs`：
publish 后 `accepted_working_view` → advance closed exit 0 → `closed_unpublished`；
`01-posture-duplicate-table.mjs`：`frameOk:true`；`02-cases-throw.mjs`：
bad ledger → handler rejected（EISDIR/EACCES/ENOTDIR）；`04-settings-truncation.mjs`：
768→500 且 tail 丢失；`06-pevc-invisible.mjs`：candidate lane 存在但
`reliability.validation=missing`、`process.pev.iteration=null`。

**未跑：** `/bizsim/final` 的 EISDIR 同属 read-route throw，未单独开卡；doctor 两条
未开卡（P3 观察）。

### Round 22–24 汇总

- **15 张 bug 卡**，全部 `修就绪`、`fix: none`，未改产品代码：
  P1（3）：locale、cases-open、candidate-set；
  P2（12）：final-link、create-case residue、adopt-pack、adopt-residue、setup-create、
  H2-before、published-demote、posture-table、unmount-test（R21）、
  cases-throw、settings-truncate、pevc-invisible。
- 另有 7 条确认观察未开卡：init BP EACCES、doctor port/run-set、Cases key/busy、
  Cases current、store poll leak、Process not_ready、run-set parent 丢失；owner
  `deployment`/`client`/`store`。
- 全量 `pnpm test` 未在本轮跑；`openspec:check` PASS；15 张卡均过 guard。

### Round 25（gates：trace / panel + 1 refuted）

**选面理由：** 上一轮打了 candidate/publish/posture 的路径；本轮换到 trace 与 panel
这两个“门禁只看文件存在/phase”的薄弱处。工作树里有并发修复，本轮刻意只读
`src/lib/gates/**`（未修改）与对应 spec，避免和修复中的文件混在一起。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R25-H1 | blocked/superseded run 的 goal 必须 complete/blocked | run-gates:354-380 | **confirmed** → [BUG trace-blocked](../bugs/BUG-067-trace-blocked-goal-unchecked.md)（active goal 的 blocked run 仍 ok:true） |
| R25-H2 | panel/PANEL.md 必须报告 consensus/dissent/conditions/unanswered | expert-panel:68-72 | **confirmed** → [BUG panel-empty](../bugs/BUG-058-panel-empty-not-checked.md)（空文件仍 ok:true） |
| R25-H3 | FINAL 的 Open gaps 空白（含空格）必须失败 | decision-brief:70-73 | **refuted** — `sectionBody` trim 后为 `''`，gate 已失败 |
| R25-H4 | 每个 gate 的必需 section 用真实 section 判定，不用 substring | 各 gate 的 section 契约 | **unverified（观察）** — `basis`/`assessment` 的 `has('## ...')` 可被正文/代码块命中；未开卡 |

**实跑：** `runtime/tmp/explore/round25-trace-blocked.mjs`：blocked/simulated +
active goal + analyst/critic child → `{ok:true, errors:[]}`；panel 内联脚本：合法
RUBRIC/brief/3 verdict + 空 PANEL.md → `{ok:true, errors:[]}`；FINAL whitespace
Open gaps → 失败（refuted）。

### Round 26（CLI/读边界：6 张卡）

**选面理由：** trace/panel 是 gate；本轮看“gate 之外的写/读/诊断路径”：
doctor、list/index、restore、adopt/migrate 复制、publish receipt。仍避开工作树
中正在修改的 `cockpit/*`、`lifecycle`、`setup`、`adopt` 等文件；新卡都落在本轮
只读的 clean surfaces。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R26-H1 | doctor 的 run-set 必须区分目录/文件 | doctor 输出契约 | **confirmed** → [BUG doctor run-set](../bugs/BUG-055-doctor-run-set-false-pass.md)（runs 是文件仍 PASS） |
| R26-H2 | list/index 对 runs 文件给 actionable error，不抛 ENOTDIR | `bsim list` read-only 枚举 | **confirmed** → [BUG list/index](../bugs/BUG-057-list-index-broken-run-set-raw-error.md) |
| R26-H3 | doctor --json 的 port 等于实际检查的 port | --json 报告实际检查对象 | **confirmed** → [BUG doctor port](../bugs/BUG-054-doctor-json-port-mismatch.md)（`--port 59999` 仍报 3132） |
| R26-H4 | restore --to 不能写进 pack/home | deployment:158-162；assertCaseRoot 先例 | **confirmed** → [BUG restore](../bugs/BUG-063-restore-target-inside-home.md) |
| R26-H5 | adopt/migrate 不把源 symlink 带进目标 case | case-export 的 symlink refusal；run bundle 自包含 | **confirmed** → [BUG symlink copy](../bugs/BUG-052-case-copy-preserves-symlinks.md) |
| R26-H6 | publish 的 receipt seq 必须对应 FINAL 的 presented 事件 | publish/present 契约（FINAL 语义） | **confirmed** → [BUG publish receipt](../bugs/BUG-061-publish-receipt-wrong-file.md) |

**实跑：** doctor runs-file → `PASS run-set`；`bsim list/index` → status 2 +
`ENOTDIR ... scandir .../runs`；doctor `--json --port 59999` → `port:3132` /
`checks.port: "59999 is free"`；restore 到 home → exit 0 + `state.json`；adopt 源
symlink → exit 0 + 目标 symlink；publish 用 DRAFT 的 seq 7 + FINAL receipt →
`accepted_working_view`。

**未跑：** `bsim migrate-case` 的 symlink 端到端命令（与 adopt 同一 `copyTree`
模式，已静态确认）；Windows 路径。

### Round 25–26 汇总

- 新增 **8 张 bug 卡**，全部 `修就绪`、`fix: none`：
  trace-blocked、panel-empty、doctor-run-set、list-index、doctor-port、
  restore-target、symlink-copy、publish-receipt。
- 加上上一轮 15 张，共 **23 张 live bug 卡**（3 P1 / 20 P2）；本轮没有修改任何
  产品代码、测试或契约。
- 23 张卡过 guard；当前 `openspec:check` 被并发 active change
  `2026-11-14-candidate-set-validated` 的 Delivery Record 阻塞（不是本卡产物），未改它；
  全量 `pnpm test` 未跑（工作树有并发修复，本轮以 clean-surface 的 keyless/CLI 复现为准）。
- 并发修复说明：本轮发现都来自工作树未修改的 `src/lib/gates/**`、
  `commands/doctor.mjs`、`commands/runs.mjs`、`lib/case-archive.mjs`、
  `lib/case-adopt.mjs`、`lib/publish.mjs`；`cockpit/*` 等正在被修复的文件未用于
  新结论。

### Round 27（修复波之后：未修观察 + 修复自带边界，8 张卡）

**触发：** 上一轮 23 张卡已在 `f7b5810` 修复并归档；HEAD `6fc2e61` 是修复后的代码。
本轮专门打「修复没覆盖的旧观察」和「修复本身的新边界」，不重复已归档 bug。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R27-H1 | 最后一个 projection subscriber 离开后不再 poll | store 的 subscription/pause 契约 | **confirmed** → [BUG store-poll](../bugs/BUG-066-store-poll-after-unsubscribe.md) |
| R27-H2 | 同一 workspace 多 run 的 CaseCard key/busy/current 正确 | cockpit:205-210；React key | **confirmed** → [BUG cases-key](../bugs/BUG-053-cases-key-busy-current.md) |
| R27-H3 | Process 在 not_ready 时仍展示已取到的 phase/gates | cockpit:289/320 | **confirmed** → [BUG process-not-ready](../bugs/BUG-060-process-not-ready-hides-detail.md) |
| R27-H4 | run-set 拒绝面板同时命名 parent 与 run-set | cockpit:370-377/384-388 | **confirmed** → [BUG run-set-parent](../bugs/BUG-064-run-set-refusal-loses-parent.md) |
| R27-H5 | `bsim init` 的 BP 不可读也不留 run set | deployment:603-614 | **confirmed** → [BUG init-bp](../bugs/BUG-056-init-bp-unreadable-leaves-run-set.md) |
| R27-H6 | `bsim setup` 在 pack 预检失败前不创建 profile | D94；setup preflight 注释 | **confirmed** → [BUG setup-profile](../bugs/BUG-065-setup-creates-profile-before-preflight.md) |
| R27-H7 | panel gate 接受语义完整但不带四个标签的 PANEL | expert-panel:68-72（语义，无标签） | **confirmed** → [BUG panel-labels](../bugs/BUG-059-panel-report-requires-labels.md)（gate 与 skill/模板契约不一致） |
| R27-H8 | restore 的 sidecar basename 不能逃出 `runs/` | run bundle 位于 `<workspace>/runs` | **confirmed** → [BUG restore-sidecar](../bugs/BUG-062-restore-sidecar-basename-escapes-runs.md) |

**实跑：**

- `repro-poll-leak.mjs`：unsubscribe 后 4.3s 内 3 次 fetch，timer armed，listener 0。
- `repro-cases-keys.mjs`：keys `[w1,w1]`；点 case-a，case-a/case-b 都 busy。
- `repro-process-not-ready.mjs`：detail 已 fetch，页面仍只显示 not_ready box。
- `repro-run-set-workspace.mjs`：failure 只有 `{code,status}`，parent/run-set 不渲染。
- `init` + `chmod 000 bp`：exit 2，`runs/.bizsim.json` + `.gitignore` 存在。
- `setup` 空 home + 无 pack：exit 2，`profiles/bizsim` 已创建。
- panel 合法 verdict + 无标签 PANEL：四个 `does not report ...`。
- restore sidecar `original_basename: "../escaped"`：exit 0，run 到 `<ws>/escaped`。

**未跑：** 真页面（Cases/Process 的浏览器形态）；`setup` 的完整成功路径（本轮只打
失败预检）；Windows 路径。

### Round 27 汇总

- 新增 **8 张 P2 bug 卡**，全部 `修就绪`、`fix: none`；本轮未改产品代码/测试/契约。
- 累计探索产出 **31 张 bug 卡**：23 张已在 `f7b5810` 归档修复，8 张是本轮新 live。
- 当前工作树干净；`pnpm openspec:check` 待本轮卡面校验；全量 `pnpm test` 未跑。

### Round 28（修复波后新边界：gate 形状 / 写入原子性 / case target，7 张卡）

**触发：** 上一轮 8 张卡已由后续 fix wave 修复并归档（`03a7096`/`ee9434b`/`e116585`）；
本轮避开已修面，转打 gate 的 section 解析、brief 写入、basis digest、case target 和
publish 的 FINAL identity。旧 client 复现（poll/cases/process/run-set/locale/open-case）
均已通过，未重复开卡。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R28-H1 | gate 的 section 检查不会被代码块/prose 标题骗过 | structure 的 CURRENT 派生；assessment 的 Core conclusion；basis 模板的 Readiness Summary | **confirmed** → [BUG-068](../bugs/BUG-068-gate-heading-substring.md)（structure/assessment/basis 三个 gate） |
| R28-H2 | final gate 只从 FINAL 顶部 header 读 outcome_kind | decision-brief:75-91；FINAL 模板 | **confirmed** → [BUG-069](../bugs/BUG-069-final-outcome-header-anywhere.md)（移进 Open gaps 仍 PASS） |
| R28-H3 | `brief --write` 多文件失败要么全成功、要么全不变 | `writeBrief` 注释；brief gate 三文件 digest 一致 | **confirmed** → [BUG-070](../bugs/BUG-070-brief-write-partial.md)（FINAL 只读时 ASSESSMENT 已改） |
| R28-H4 | `brief --write` 不跟随 case 内 symlink 写到 bundle 外 | run bundle 自包含；case-export 的 symlink refusal | **confirmed** → [BUG-071](../bugs/BUG-071-brief-write-symlink.md) |
| R28-H5 | v2 basis digest 按 header 名规范化 readiness，大小写无关 | simulation-basis:116-128；sources gate 的大小写不敏感 | **confirmed** → [BUG-072](../bugs/BUG-072-digest-readiness-header-case.md)（只有小写 header 稳定） |
| R28-H6 | import/migrate/restore 不接受 run-set 根作为 case target | deployment:158-162；`<workspace>/runs/<case>` 布局 | **confirmed** → [BUG-073](../bugs/BUG-073-case-writer-accepts-run-set-root.md)（import 到空 `runs/` 破坏 workspace） |
| R28-H7 | publish 的 presented FINAL 必须属于当前 case，不是同名后缀 | publish/present；deliverables/presented 的 FINAL 语义 | **confirmed** → [BUG-074](../bugs/BUG-074-publish-presented-final-suffix.md)（另一个 workspace 同名 case 的 FINAL 事件也接受） |

**实跑：**

- structure：真实 `- phase: intake` + code-block `- phase: framed` → `ok:true`。
- assessment/basis：`## Core conclusion`/`## Readiness Summary` 只在 fenced block → `ok:true`。
- final：删顶部 `- outcome_kind`，在 `## Open gaps` 写 `- outcome_kind: adopted` → `ok:true`。
- brief partial：FINAL `chmod 444`，`brief --write` exit 2，ASSESSMENT changed `true`。
- brief symlink：ASSESSMENT symlink 到外部，`writeBrief` `ok:true`，外部 changed `true`。
- digest：`Readiness`/`READINESS` 表头下 readiness flip 改变 digest；`readiness` 不变。
- import：`<dst>/runs` 为空时 import exit 0，`<dst>/runs/state.json` 存在；`bsim list` 拒绝该 workspace。
- publish：FINAL receipt seq 7 + 另一 workspace 同名 FINAL 的 presented 事件 → `accepted_working_view`。

**未跑/未开卡：** `checkFinal` 空 section、`TBD` 全文等弱形状；已修 client 行为只做回归验证，
未重复开卡；全量 `pnpm test` 未跑（工作树有并发归档动作）。

### Round 28 汇总

- 新增 **7 张 P2 bug 卡**（BUG-068..074），全部 `修就绪`、`fix: none`；未改产品代码。
- 累计探索产出 **38 张卡**（31 张已归档/修，7 张本轮 live）；编号到 BUG-074。
- 当前工作树有并发 fixer 的归档移动（不是本卡产物）；本轮只用 clean/当前 HEAD 复现，
  不把并发改动当新缺陷。


## Round 32–35（2026-11-17，搬动/清扫面）

**选面理由：** 2026-11-16 的入口树收敛（`054833c`，110 files）和 11-17 的清扫把风险从
“测试文件搬动”换到“gate 输入 / 清扫残留 / 交付物”。本轮按 N1–N4 一轮跑完，优先找
“门禁还在扫有内容的树 / redirect 还是那个产品 / 交付物还是对的那一份”。

**本轮边界：** 只读 + keyless；主树只跑 `pnpm verify` / `pnpm test` / `pnpm test:mutants` 等
read/restore 命令；对抗探针在一次性副本或 worktree；不改产品代码、测试、契约。bug 卡
`fix: none`、`修就绪`，不开 fix change。

### R32（N1）· gate 输入与空扫描

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R32-H1 | 每个 gate 的路径输入都存在且非空 | surface-contract 的 “missing or empty input must fail” + `static-shapes` 先例 + `gate-inputs.json` | **confirmed（输入面）** — 157 项输入中 0 missing（retired 列表按“不应存在”排除）；无空目录；见 `gate-inputs.json` |
| R32-H2 | 删掉一个 scan root 会让 owner gate 红 | 同 H1；`dev-isolation` 的迁移教训 | **refuted** — `probes`/`checks` 缺失时 `checkDevIsolation` 仍 `ok:true` → [BUG-096](../bugs/BUG-096-dev-isolation-empty-scan.md) |
| R32-H3 | 空 map / 缺 map dir 会红 | `doc-maps` 的空 map 承诺 | **confirmed** — `probes/analyze` 缺失与只剩 README 都红 |
| R32-H4 | 新 group / 空 Groups / 重复 positioning 会红 | `surface` 的 group/positioning 承诺 | **confirmed** — 新 group、库文件 row、glob 0 匹配、只写 `不装：`、重复 positioning 都红 |
| R32-H5 | 目录匹配 glob 也会红（glob 必须匹配文件） | surface-contract “a glob row matches at least one file”；docs-links “a glob matches at least one file” | **refuted** — `checks/gate*` 只匹配 `checks/gates` 目录时 `surface` 绿 → [BUG-097](../bugs/BUG-097-surface-directory-only-glob.md)；`checks/probe-dir-only/*` 只匹配空子目录时 `docs-links` 绿 → [BUG-098](../bugs/BUG-098-docs-links-directory-only-glob.md) |
| R32-H6 | redirect 指向错但存在的文件会红 | surface-redirects “where a retired path went” | **refuted** — `dev/`→`tools/README.md` 仍绿；live `status-audit` 行指向 no-CLI 模块 → [BUG-101](../bugs/BUG-101-surface-redirect-identity.md) |
| R32-H7 | `_dist/安装手册.md` 的死路径会红 | 手册是 tracked handoff；docs-links 的 live carrier 承诺 | **refuted** — 手册加 `checks/<probe>.mjs` 后 `docs-links` 绿 → [BUG-099](../bugs/BUG-099-docs-links-install-manual.md) |
| R32-H8 | `docs-links` 的 dead inline / dead glob / 归档指针仍会红 | 同一 gate 的 live 路径承诺 | **confirmed** — dead inline、dead glob 都红；20 张归档卡指针跟随新卡名后 `docs-links` 绿 |

### R33（N2）· 搬动语义 / 用例集

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R33-H1 | `054833c` 的 110 个文件只改路径/depth/gate 输入，不改行为 | commit message 的 “rename + depth + gate inputs” | **unverified（部分）** — `--numstat` 有 130 个非 0/0（含 20 个 bug 卡指针、docs、gate 输入、depth）；未做逐 hunk allowlist，留 owner |
| R33-H2 | `3896165` 的 55 个 suite 用例名不变 | “No product behavior” + JUnit `classname`+`name` | **confirmed** — parent 55 / child 55（47 checks + 8 contracts），按 rename map 对齐，`same=55/55`；见 `r33-case-diff.json` |
| R33-H3 | 8 个 contracts suite 的 lane 从 checks→spec，且不 spawn | lane grammar + JUnit | **confirmed** — child spec 75 files；8 个 suite 全绿；`spec` 的 misdeclaration 未触发 |
| R33-H4 | 搬动不改 generated client | `client-modules.spec.mjs` 的新鲜构建承诺 | **confirmed** — `node tools/build/client.mjs` 后 `git diff --exit-code packages/bizsim-pack/src/client/client.js` = 0 |
| R33-H5 | `pnpm test:bilingual` 的 7 个显式路径仍存在 | package.json + 同一 command | **confirmed** — 89 tests pass / 0 fail |
| R33-H6 | census 的 path/lane/`test(` 数在 parent/child 都自洽 | census baseline | **confirmed** — parent 55 checks / child 47 checks + 75 spec；两树 `--list` 均 exit 0 |
| R33-H7 | redirect 目标的内容身份 | `git show -M` + 内容 | **unverified** — 目录行多为 delete/add，未逐文件 hash；BUG-101 的 status-audit 行是已知反例 |

### R34（N3）· 契约 / 清扫残留

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R34-H1 | `surface` 的异常表/positioning/redirect 负例覆盖 14 条 | `surface.test.mjs` + live probe | **refuted（部分）** — 12/14 红；dir-only glob 与 wrong-existing redirect 绿（BUG-097/101） |
| R34-H2 | `doc-maps` 的 map 缺项/空 map 会红 | doc-maps 承诺 | **confirmed** — 缺 dir、空 dir 都红 |
| R34-H3 | `docs-links` 的 dead path/glob 会红 | docs-links 承诺 | **confirmed** — dead inline、dead glob 都红；`_dist` 未扫（BUG-099） |
| R34-H4 | 正文 suite/case 数与 live 一致 | census / `--list` | **refuted** — live 174（50/76/47/1）/ 1416 tests；`docs/testing.md:55` 172（49/75/47/1）/ 1382；`docs/evaluation.md:24` 173；`evaluation.md:68` 说 “does not restate” 却又 restate 173 |
| R34-H5 | 归档/快照引用在清扫后仍可解析 | docs-links archive pointer | **confirmed** — 20 张归档 bug 卡指针跟随新卡名后绿；archive 正文仍 exempt |
| R34-H6 | `tests/lib/README` 的组数与表一致 | doc-structure + table | **refuted（观察）** — 第 3 行 “Six groups”，表 8 行（6 lib + host/cockpit carriers）；owner docs |
| R34-H7 | `surface` 的 README 与 contract “同一句话” | surface-contract §Root positioning | **refuted（观察）** — gate 只查 `面：`/`装：`/`不装：` 标记，不比较正文；owner checks |
| R34-H8 | ledger 对没有 frozen 引用的 retired path 也覆盖 | surface-contract “a future move cannot quietly skip the ledger” | **unverified/观察** — gate 对 5 行无 frozen 引用只给 warning；无 frozen 引用的 move 可从两表消失；owner checks |

### R35（N4）· 交付 / 已安装态

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R35-H1 | HEAD 的 full `pnpm verify` 含 pack gates 全绿 | `pnpm verify` 的 21 gates | **confirmed** — PASS 21 gates；pack-artifact/pack-install 绿；report `runtime/reports/verify/...` |
| R35-H2 | `verify:fast` 会跳过 pack gates | `verify.mjs --skip-pack` | **confirmed（已知）** — 19 gates PASS，SKIP pack-artifact/pack-install；两步窗口仍在，owner release |
| R35-H3 | tarball install → profile → doctor 绿 | `pack-install` 的真实 tarball | **confirmed** — `pack-install` PASS；`gui.sh --check` “launch: ready” |
| R35-H4 | `export-dist` 拒绝 dirty；`--allow-dirty` 的记录可被后续 gate 抓住 | dirty-guard + artifactSourceLag | **confirmed（静态）** — `export-dist` 先 `dirtyTreeProblem` 再 pack；`--allow-dirty` 的 pack 漂移会被 `artifactSourceLagProblems`/`packDriftedPastCommit` 红；未实跑 `--allow-dirty`（会写 `_dist`） |
| R35-H5 | `build:client` 字节一致 | generated client | **confirmed** — same hash/diff 0 |
| R35-H6 | dev-home profile 指向当前 pack | `runtime/harness-home` 本地 | **confirmed（local-only）** — `dsh-bizsim-pack -> ../../../../../packages/bizsim-pack`；`gui.sh --check` ready |
| R35-H7 | 14 mutants 仍全 killed | `pnpm test:mutants` | **confirmed** — 14/14 killed |
| R35-H8 | source map 覆盖所有 module/suite | `doc-structure.spec.mjs` | **confirmed** — src map / tests/lib map 全绿；`typecheck` / `test:bilingual` PASS |

**本轮结果：** 6 张 P2 bug 卡（BUG-096..101），全部 `修就绪`、`fix: none`，未修复；
5 条观察（docs 数字、tests/lib 组数、surface README 正文、ledger 无 frozen 引用、doc-maps
dirs:false 子目录）保留 owner；另有 1 条 `unverified`（`054833c` 逐 hunk allowlist）。
**不写“没有副作用”**：N1/N3 有 6 个确认缺口；N2/N4 的关键绿是 confirmed，不等于全绿。

**实跑：**

- `pnpm verify` → PASS（21 gates；`full-verify.log`）
- `pnpm test` → 174 files / 1416 tests / 0 fail（31.3s；`full-test.log`）
- `pnpm test:mutants` → 14/14 killed（`mutants.log`）
- `pnpm typecheck` → PASS；`pnpm test:bilingual` → 89 pass（`typecheck.log` / `bilingual.log`）
- `node checks/test/run.mjs --list` → checks 50 / spec 76 / e2e 47 / entry 1（exit 0）
- `pnpm test:checks`（HEAD）→ 50 files / 389 tests；parent/child `checks` 55/47；child `spec` 75
- `node probes/analyze/backlog.mjs --strict` → exit 0；`node probes/analyze/archive.mjs --strict` → 211/211 complete
- `bash tools/dev/gui.sh --check` → launch ready；`runtime/harness-home` profile link 正确
- 对抗探针：`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs` → `r32-probes.json`；
  `gate-inputs.mjs` → `gate-inputs.json`；`compare-cases.mjs` → `r33-case-diff.json`

**证据：** `runtime/tmp/explore/tree-audit/`（`gate-inputs.json`、`r32-probes.json`、
`r33-case-diff.json`、`full-verify.log`、`full-test.log`、`mutants.log`、`typecheck.log`、
`bilingual.log`、`gui-check.log`、`probe-empty-inputs.mjs`、`compare-cases.mjs`）+
`runtime/tmp/explore/regroup-{parent,child}` / `head-build` worktree。

**未跑：** `054833c` 的逐 hunk 内容 allowlist；`export-dist --allow-dirty` 的实跑（会写 `_dist`）；
真页面 / live（本轮搬动未触及 `presets/`/`scaffold/`/`skills/`，keyless 足够）。

**收手判断：** 6 张 P2 卡 + 5 条观察 ≈ 11 个发现；N1/N3 的缺口已直接开卡；N2/N4 的
confirmed 不重复开卡。按用户口径“找到差不多 10 来个收手”，停止本轮，不修。

## Round 36（2026-11-17，N5 runtime / development-time 分离）

**选面理由：** 用户点名：发布到 runtime 的脚本/代码不应依赖开发期脚本（tests、env setup、
verify），发布物也不应把 dev source/docs 带进去。本轮只看 **tarball / installed profile /
runtime import graph / model-visible scaffold / run-local CLI**，不看产品语义。

**本轮边界：** 只读 + keyless；用 `_dist/dsh-bizsim-pack-0.5.6.tgz` 的解压物、pack 的
import graph、probe；不跑 live；不改产品代码/测试/契约。10 张 P2 卡全部 `fix: none`、
`修就绪`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R36-H1 | 发布 tarball 只含 runtime 可达的文件 | package exports + import graph + pack-artifact | **refuted** — 18 client source / 166,681 B = 60.8% of 274,189 B；runtime graph 0 个 `src/client/*.mjs` → [BUG-106](../bugs/BUG-106-runtime-client-source-in-pack.md) |
| R36-H2 | tarball 内 doc 的 inline path 都能解析 | 解压后 `exists`；docs-links 的 live carrier 承诺 | **refuted** — README/CHANGELOG/src README/src client README/scripts README 引用 tests/checks/tools/docs/_backlog，解压后不存在 → [BUG-107](../bugs/BUG-107-runtime-dev-docs-in-tarball.md) |
| R36-H3 | pack README 的 Install 段在 installed profile 可用 | “Install” 段 + 用户只有 `dsh` | **refuted** — 第一行 `source tools/dev/env.sh`，全部 `pnpm dsh` → [BUG-108](../bugs/BUG-108-pack-readme-install-dev-commands.md) |
| R36-H4 | run manual 不含 repo dev 流程 | runtime case 没有 `_backlog`/tests | **refuted** — OPERATIONS:169 `_backlog` card + red test；method-library:19 `_backlog/methods` → [BUG-109](../bugs/BUG-109-scaffold-backlog-process.md) |
| R36-H5 | run manual 的引用在 case 内可解析 | case 没有 `docs/` | **refuted** — PHASES:70 `docs/design/50-run-state.md` → [BUG-110](../bugs/BUG-110-scaffold-docs-design-path.md) |
| R36-H6 | run manual 只列安装用户可用的 bsim 分支 | `./bin/bsim` 的 DSH_HOME/PATH/REPO_FALLBACK | **refuted** — AGENTS:38/README:36/OPERATIONS:112 都写 `repo copy` → [BUG-111](../bugs/BUG-111-scaffold-repo-copy-promise.md) |
| R36-H7 | run-local resolver 不依赖 repo checkout | wrapper 注释 “self-sufficient” | **refuted** — `init.mjs` + `bin/bsim.mjs` 的 `REPO_FALLBACK` → [BUG-112](../bugs/BUG-112-runtime-resolver-repo-fallback.md) |
| R36-H8 | runtime CLI 不依赖 devDependency | pack deps vs `node --import` | **refuted** — `.ts` → `tsx/esm`；clean cwd `ERR_MODULE_NOT_FOUND`；pack 无 tsx → [BUG-113](../bugs/BUG-113-bsim-start-tsx-dependency.md) |
| R36-H9 | resolver 选 case 记录的 pack | `state.created_with` vs `installedPack` | **refuted** — 按 profile 名/顺序选，不读 `created_with` → [BUG-114](../bugs/BUG-114-runtime-resolver-pack-version.md) |
| R36-H10 | runtime error 指向用户安装 | `bsim setup` no-row 文案 | **refuted** — 只给 `link:` dev 安装 → [BUG-115](../bugs/BUG-115-setup-dev-link-advice.md) |
| R36-H11 | runtime import 只到 pack 内 / node builtin | 静态 import 扫描 | **confirmed** — `packages/bizsim-pack/src` / `scripts` 无 external import；90-file graph 全 pack-relative |
| R36-H12 | tarball 不含 tests/checks/tools/probes | tar 列表 | **confirmed** — 0 matches（tests/checks/tools/probes） |

**本轮结果：** 10 张 P2 卡（BUG-106..115），全部 `修就绪`、`fix: none`，未修复；
4 条 P3 观察：

- `packages/bizsim-pack/src/client/client.js:1` 生成 banner 写 `run pnpm build:client`
  （runtime 文件里的 dev 命令）；
- `packages/bizsim-pack/src/host/credentials.mjs:18` 注释引用
  `docs/guides/63-dev-environment.md`；
- `packages/bizsim-pack/presets/lead/preset.patch.yml:40` 注释引用
  `tests/contracts/presets.spec.mjs`；
- `packages/bizsim-pack/README.md` 的 “Prerequisites: pnpm available to DSH” 需要确认是
  host 安装前提还是 runtime 前提。

**不写“没有副作用”**：H1–H10 有 10 个确认缺口；H11/H12 的绿只说明 import 面和文件类型面
干净，不等于 artifact 最小。

**实跑：**

- `node runtime/tmp/explore/runtime-boundary/probe-runtime-boundary.mjs` → `probe.json`
- `tar -xzf _dist/dsh-bizsim-pack-0.5.6.tgz` → `runtime/tmp/explore/runtime-boundary/tarball/`
- `pnpm openspec:check` / `docs-links` → PASS（10 张卡过 shape）
- `tsx` clean-cwd probe → `ERR_MODULE_NOT_FOUND`（`probe.json` 的 `tsx.cleanCwd`）
- pack gates 不在本轮重跑；pack 源未改；R35 的 full `pnpm verify` 仍是对 HEAD 的交付证据。

**证据：** `runtime/tmp/explore/runtime-boundary/`（`README.md`、
`probe-runtime-boundary.mjs`、`probe.json`、`tarball/`、`clean-cwd/`）。
10 张卡已归档于 `_backlog/_archive/bugs/`（BUG-106..115）。

**未跑：** 真实 `pnpm export-dist` 新切（用的是 17:01 的 0.5.6 tarball）；installed profile
的双版本行为复现（BUG-114 是静态/代码路径，留修复者）；live。

**收手判断：** 10 张 P2 卡 + 4 条 P3 观察 = 14 个发现；用户要求 ≥10，收手。

## Round 37（2026-11-18，N6 低置信度 / 修复下一格）

**选面理由：** 2026-11-17/18 的修复波（BUG-096..119）把上一轮缺口都钉住了；修复本身是
最低置信面——新 guard 的边界通常比症状窄。本轮只打“修复的下一格”和产品 gate 的
empty/fenced 形状，不重复上一波的同一测试。

**本轮边界：** 只读 + keyless；用测试 helper 构造真 run bundle；副本里改
assessment/basis/sources/final/panel 的 section，直接 `runGate`；fix-boundary 探针在
一次性副本/临时包；不改产品代码/测试/契约。10 张 P2 卡全部 `fix: none`、`修就绪`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R37-H1 | assessment 的空/fenced required section 会红 | `## Core conclusion` / `## Human decisions needed` 是结论面 | **refuted** — 空 body、空 fence 都绿 → [BUG-120](../bugs/BUG-120-assessment-empty-sections.md) |
| R37-H2 | basis 的空 Readiness Summary 会红 | readiness 是 Basis 的人类结论 | **refuted** — 只留表头/分隔行仍绿 → [BUG-121](../bugs/BUG-121-basis-empty-readiness.md) |
| R37-H3 | sources 的空 Coverage 表会红 | coverage 是 sources gate 的覆盖面 | **refuted** — 表头保留、0 数据行仍绿 → [BUG-122](../bugs/BUG-122-sources-empty-coverage.md) |
| R37-H4 | final 的空/fenced required section 会红 | required section 的内容是 FINAL 的结论 | **refuted** — `Risks and triggers` 空、`90-day actions` 空 fence 都绿 → [BUG-123](../bugs/BUG-123-final-empty-sections.md) |
| R37-H5 | panel 的 heading-only / table-only report 会红 | 四个 report 必须有正文 | **refuted** — `### none today`、仅表头都算内容 → [BUG-124](../bugs/BUG-124-panel-empty-reports.md) |
| R37-H6 | pack identity 覆盖 shipped dotfile | BUG-118 的“完整 installed surface” | **refuted** — `pnpm pack` ship `src/<probe>.mjs`，digest 不变 → [BUG-125](../bugs/BUG-125-pack-identity-shipped-dotfile.md) |
| R37-H7 | terms 扫 shipped dot-directory | BUG-105 的“shipped tree is scanned” | **refuted** — `presets/<hidden>/SKILL.md` 的 retired term 不红 → [BUG-126](../bugs/BUG-126-terms-shipped-dotfile.md) |
| R37-H8 | directory redirect row 必须指向产品目录 | BUG-101 的 “names the product” | **refuted** — `dev/`→`tools/` 仍绿 → [BUG-127](../bugs/BUG-127-surface-redirect-directory.md) |
| R37-H9 | renamed redirect row 的 script 必须是 successor | 同上 | **refuted** — `... retired; use pnpm test` 仍绿 → [BUG-128](../bugs/BUG-128-surface-redirect-script.md) |
| R37-H10 | packed doc 的 flag 形状 repo path 会红 | BUG-106/107 的 packed-document rule | **refuted** — `--out=docs/x.md` 不红 → [BUG-129](../bugs/BUG-129-artifact-packed-doc-flag.md) |
| R37-H11 | shipped symlink 也进 identity | 同 H6 | **refuted（无 bug）** — `pnpm pack` 不 ship symlink（`symlinkShipped:false`），digest 不变是正确行为 |
| R37-H12 | 修复波原来的负例仍会红 | 096..119 的 tests | **confirmed（抽样）** — R32/R36 的 baseline green + 10 个新 mutation；未重跑全部旧负例 |

**本轮结果：** 10 张 P2 卡（BUG-120..129），全部 `修就绪`、`fix: none`，未修复；
1 个 refuted（symlink 不 ship，不是 bug）；1 个 panel “None” 观察
（`PLACEHOLDER_REPORT` 不含 `none`，但 “None” 可能是合法的“无 consensus”，未开卡）。
**不写“没有副作用”**：H1–H10 是 10 个确认缺口；H12 只抽样。

**实跑：**

- `node runtime/tmp/explore/low-confidence/probe-gate-empties.mjs` → `gate-empties.json`
- `node runtime/tmp/explore/low-confidence/probe-more-gates.mjs` → `more-gates.json`
- `node runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs` → `fix-boundaries.json`
- `pnpm openspec:check` / `docs-links` → PASS（10 张卡 shape）

**证据：** `runtime/tmp/explore/low-confidence/`（README、3 个 probe、3 个 JSON）。
10 张卡已归档于 `_backlog/_archive/bugs/`（BUG-120..129）。

**未跑：** `runGate('all')` 的完整组合（每张卡是单 gate probe）；panel “None” 的
语义判定；live。

**收手判断：** 10 个候选里只有 3 个过契约复核；没有凑到 10 张 P2。收手，不把 P3
写成 P2；下一轮换面再挖。

## Round 38（2026-11-18，N7 case lifecycle / cockpit read 边界）

**选面理由：** 修复波之后，最薄的地方从“gate 内容”换到 **case 的字节形状** 和
**cockpit 读路由的降级**：export/import 的 tar 与目录、archive/restore 的
move-then-append、cases/projection 对坏 workspaces 的响应。这些都是 keyless 可判、
但现有测试只覆盖 happy path 的面。

**本轮边界：** 只读 + keyless；用测试 helper 造真 case、真 tar、真 route handler；
一次性副本/临时 workspace；不改产品代码/测试/契约。10 个候选；契约复核后保留 3 张
P2 卡（`fix: none`、`修就绪`），其余 7 个转为候选记录。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R38-H1 | export/import 保留 case 的目录形状 | `bsim init` 的 19 个目录；round-trip | **refuted（契约一致）** — 80-case-data 的 export 是 USTAR + manifest 文件；空目录不在契约，观察 |
| R38-H2 | archive/restore 的 move + audit 是一个动作 | move-then-append 的失败语义 | **refuted** — append EISDIR 后 case 已移动/已恢复 → [BUG-131](../bugs/BUG-131-archive-append-failure-after-move.md) / [BUG-139](../bugs/BUG-139-restore-append-failure-after-move.md) |
| R38-H3 | multi-run workspace 的 projection 命名原因 | `resolveRunForSession` 的 error/runs | **refuted（契约一致）** — cockpit spec 的 projection codes 只有 no-run/not-a-run/run-set-as-workspace；multiple-runs 不是契约码 |
| R38-H4 | 坏 `runs/` 在 cases home 里可见 | `readCase` 的 error 降级契约 | **refuted（契约一致）** — project workspace 要求 `runs/` 是目录；`runs` 文件不是 project，isWorkspace false 正确 |
| R38-H5 | import 拒绝 end marker 之后的字节 | tar 完整性 | **refuted（加固）** — USTAR 读标准忽略 end marker 后字节；不是 manifest file，P3 |
| R38-H6 | packed doc 的 Windows 风格 repo path 也红 | BUG-129 的 flag 规则 | **refuted（不是 repo path）** — 仓库路径是 POSIX `/`；反斜杠是 Markdown 转义/Windows 拼写，P3 |
| R38-H7 | same-basename redirect 目标必须是当前产品 | BUG-101/127/128 的 product 规则 | **refuted** — 同 basename 假文件仍绿 → [BUG-136](../bugs/BUG-136-surface-same-basename-target.md) |
| R38-H8 | export 拒绝非普通文件而不是静默丢 | symlink 已经拒绝的先例 | **refuted（加固）** — FIFO 不是合法 case 文件；拒绝比静默跳过好，但不是产品缺陷 |
| R38-H9 | export 不在用户 `input/` 里全局跳过 manifest.json/*.tar | case 的 input 是用户数据 | **refuted（文档行为）** — 80-case-data 明确列 manifest.json/*.tar 为 excluded；不是隐藏缺陷 |
| R38-H10 | dot-directory 的 identity/terms 仍被覆盖 | BUG-125/126 的修复 | **confirmed** — `src/<hidden>/x.mjs` 进 digest；`presets/<hidden>/SKILL.md` 的 term 红 |
| R38-H11 | duplicate required section 仍会红 | G8 的 duplicate-heading 规则 | **confirmed** — 第二个空 `## Readiness Summary` 被 G8 拒绝 |
| R38-H12 | case tar 的 PAX/GNU 长名可导入 | 用户可能用系统 tar | **unverified** — 未跑；`readTar` 只接受 USTAR type 0/0x30 |

**本轮结果：** **3 张 P2 卡**（BUG-131 / 136 / 139），全部 `修就绪`、`fix: none`，未修复。
10 个候选里 **7 个被契约复核杀掉**：130/138 是文档行为，132/133 是 cockpit 契约码，
134/135/137 是加固/P3（证据保留在 `runtime/tmp/explore/low-confidence-2/candidates/`）。
H10/H11 只说明修复的那个形状仍在；H12 仍是 unverified。**不写“没有副作用”**。

**实跑：**

- `node runtime/tmp/explore/low-confidence-2/probe-case-lifecycle.mjs` → `case-lifecycle.json`
- `node runtime/tmp/explore/low-confidence-2/probe-round38.mjs` → `round38.json`
- `node runtime/tmp/explore/low-confidence-2/probe-round38b.mjs` → `round38b.json`
- `node runtime/tmp/explore/low-confidence-2/probe-round38c.mjs` → `round38c.json`
- `pnpm openspec:check` / `docs-links` → PASS（10 张卡 shape）

**证据：** `runtime/tmp/explore/low-confidence-2/`（4 个 probe + 4 个 JSON）。
3 张卡已归档于 `_backlog/_archive/bugs/`（BUG-131 / BUG-136 / BUG-139）；7 个候选记录在
`runtime/tmp/explore/low-confidence-2/candidates/`。

**未跑：** PAX/GNU tar 的实测；cases route 的任意绝对路径读（观察，未开卡）；
`readCase` 的无界文件读（观察）；live。

**收手判断：** 10 个候选里只有 3 个过契约复核；没有凑到 10 张 P2。收手，不把 P3
写成 P2；下一轮换面再挖。

## 下一轮计划（R39–R41，合同复核）

> 2026-11-18 用户决定：先不继续在 case/cockpit 读边界上凑数；换面，按合同复核。
> 目标不是“至少 10 张卡”，而是“每个 confirmed 都有 contract/spec/test 坐标”。

| 轮 | 面 | 为什么低置信 | 首批入口 | 合同 oracle |
|---|---|---|---|---|
| **R39** | **N8 · cockpit client store / surfaces** | 现有 client 测试大多是 fixture/hook harness；store 的轮询/订阅/切换、settings 的保存/失败、surfaces 的空态/部分态仍容易“fixture 绿、真页面不对”。 | [`store.mjs`](../../../packages/bizsim-pack/src/client/store.mjs)、[`settings.mjs`](../../../packages/bizsim-pack/src/client/settings.mjs)、[`surfaces/`](../../../packages/bizsim-pack/src/client/surfaces/)、[`client-hooks.mjs`](../../../tests/helpers/client-hooks.mjs)、[`client-bundle.mjs`](../../../tests/helpers/client-bundle.mjs) | `openspec/specs/cockpit/spec.md` + 真页面 probe |
| **R40** | **N9 · run-gate 跨文件 identity** | 每个 gate 看自己的文件，但 basis digest / brief digest / publish receipt / trace 的**跨文件身份**可能只校验了一侧：文件存在、字段在，不等于两处指向同一个对象。 | [`digest.mjs`](../../../packages/bizsim-pack/src/lib/digest.mjs)、[`brief.mjs`](../../../packages/bizsim-pack/src/lib/brief.mjs)、[`publish.mjs`](../../../packages/bizsim-pack/src/lib/publish.mjs)、[`trace.mjs`](../../../packages/bizsim-pack/src/lib/trace.mjs)、[`gates/`](../../../packages/bizsim-pack/src/lib/gates/) | `openspec/specs/run-protocol/spec.md`、`decision-brief/spec.md` |
| **R41** | **N10 · DSH install / upgrade lifecycle** | setup/doctor/upgrade/uninstall、profile 行、global-home、credential 的“已安装态”跨 tarball/profile/DSH home；回归常只测 setup 的 happy path。 | [`commands/`](../../../packages/bizsim-pack/scripts/bsim/commands/)、[`setup-record.mjs`](../../../packages/bizsim-pack/src/lib/setup-record.mjs)、[`pack-id.mjs`](../../../packages/bizsim-pack/src/lib/pack-id.mjs)、[`profile-smoke.mjs`](../../../checks/release/profile-smoke.mjs) | `openspec/specs/deployment/spec.md`、`distribution/spec.md` |

**合同复核规则（从 R39 起固定）：**

1. 每个 confirmed 候选先在卡里写 **contract/spec/test 坐标**；找不到坐标的，只能是观察。
2. 合同明确说“这是文档行为 / 排除项 / 标准 tar 行为”的，**降为观察**，不开 P2。
3. 加固（更严的拒绝、更早的报错）默认 P3 观察；只有“状态已变而命令报失败”“同一个对象两处不一致”这类才升 P2。
4. 不设张数配额：一面 6–10 条假设，命中 3–5 个 solid P1/P2 或面 exhausted 就收；宁可少，不虚报。
5. 被合同杀掉的候选也在 Round 里留一行 + 坐标；证据落
   `runtime/tmp/explore/contract-first/`。
6. 仍不改产品代码 / 测试 / 契约；缺陷只开 `_backlog/bugs/` 卡。

**顺序：** R39 先跑（最便宜、真 hook 可判）；R40 次之（需要构造跨文件 fixture）；
R41 最后（tarball/profile 成本最高）。每轮结束由用户决定是否继续。

## Round 39–41（2026-11-18，合同复核：client / identity / install）

**结果：23 张 P2 卡，全部 `fix: none`、`修就绪`，未修复。** 10 个方向候选里
`BUG-146`（settings host field）在合同复核时被判定 unreachable，没有留卡；3 个
P3 观察（client interleaved opens、no-run cases probe per poll、install
uninstall kept-row report）和 1 个弱契约（RUN.md identity）只记录，不占卡。

| 轮 | 面 | 卡 | 合同坐标 |
|---|---|---|---|
| **R39** | N8 cockpit client store/surfaces | [BUG-140](../bugs/BUG-140-projection-stale-data-after-no-run.md)、[BUG-141](../bugs/BUG-141-cases-no-refetch-on-list-change.md)、[BUG-144](../bugs/BUG-144-decision-view-inject-drops-session.md)、[BUG-145](../bugs/BUG-145-cases-error-hides-last-rows.md)、[BUG-160](../bugs/BUG-160-settings-locale-starved-by-failed-save.md)、[BUG-161](../bugs/BUG-161-settings-read-after-save-stale.md)、[BUG-162](../bugs/BUG-162-projection-late-response-wins.md)、[BUG-163](../bugs/BUG-163-decision-view-no-cwd-hides-fetched-data.md) | `openspec/specs/cockpit/spec.md`（projection/cases/settings/conversation view） |
| **R40** | N9 run-gate 跨文件 identity | [BUG-142](../bugs/BUG-142-current-md-partial-derived-check.md)、[BUG-143](../bugs/BUG-143-schema-downgrade-skips-gates.md)、[BUG-151](../bugs/BUG-151-final-human-decision-contradicts-h2.md)、[BUG-152](../bugs/BUG-152-final-evidence-basis-unresolved.md)、[BUG-153](../bugs/BUG-153-bp-source-identity-ungated.md)、[BUG-154](../bugs/BUG-154-assessment-duplicate-d-ids.md)、[BUG-155](../bugs/BUG-155-panel-brief-run-unbound.md)、[BUG-156](../bugs/BUG-156-panel-report-verdict-consistency.md) | `run-protocol` / `decision-brief` / `assessment` / `expert-panel` |
| **R41** | N10 DSH install/upgrade lifecycle | [BUG-147](../bugs/BUG-147-doctor-fails-normal-version-upgrade.md)、[BUG-148](../bugs/BUG-148-credential-inherit-quoted-refs.md)、[BUG-149](../bugs/BUG-149-setup-valueless-port-records-one.md)、[BUG-150](../bugs/BUG-150-setup-create-residue.md)、[BUG-157](../bugs/BUG-157-setup-prints-failing-doctor-without-workspace.md)、[BUG-158](../bugs/BUG-158-doctor-ignores-recorded-dsh.md)、[BUG-159](../bugs/BUG-159-doctor-symlink-home-false-fail.md) | `deployment/spec.md` / `distribution` / `68` / `66` |

**R39 关键证据：** 用真 hook runtime 挂真注册组件，控制 fetch promise；不是
fixture 文本。`BUG-140` 是成功→no-run 的 stale data；`BUG-141` 是 list 同路径
不 refetch；`BUG-144` 是 conversation.view inject 丢 sessionId；`BUG-145` 是
refresh 500 用 error page 替换 last-good rows；`BUG-160/161` 是 locale/read 与
save 的串行缺口；`BUG-162` 是旧 projection 响应覆盖新响应；`BUG-163` 是
DecisionView `!cwd` 先于有效 session data。

**R40 关键证据：** 真 gate engine + 真 CLI，closed quick_review 基线；每次只改
一侧。`BUG-142` 只核 phase；`BUG-143` 删 `run_schema_version` 后 record legacy、
7 个 gate 跳过；`BUG-151/152` FINAL 只查 DEC 存在、B-* 不解析；`BUG-153`
BP.source note 无 gate；`BUG-154` duplicate D-Id last-wins；`BUG-155` panel brief
Run 不绑 state；`BUG-156` PANEL consensus/dissent 不读 verdicts。

**R41 关键证据：** 临时 DSH_HOME/profile、fake dsh、真 CLI。`BUG-147` 正常
0.5.6→0.5.7 升级被 setup-pack-digest 硬 FAIL；`BUG-148` 引号 refs 键 host 能读、
继承 empty-source；`BUG-149` 无值 --port 记 1；`BUG-150` --create 后 dsh 缺失
留目录；`BUG-157/158/159` setup 打印的 doctor 与 no-workspace/recorded dsh/
symlink home 不一致。

**合同复核杀掉 / 降为观察：**

- `BUG-146` settings field：`settingsFailure` 保留 `field` 但客户端丢；唯一
  route-produced field `custom-requires-text` 被 `settingsForSave` 预检拦住，
  当前不可达。候选卡移到 `runtime/tmp/explore/contract-first/candidates/`。
- client #4 交错 open 的 busy token（P3）、#6 no-run session 每 2s POST cases
  （P3）、install #7 uninstall kept-row 报告（P3）、identity RUN.md 身份（弱契约）
  → 观察，不开 P2。
- `TRACE.md` 明确不是 gate 输入；`logs/present.jsonl` 由 publish 自己核对；未
  重复挖。

**实跑：** `node runtime/tmp/explore/contract-first/client/probe-lifecycle.mjs`；
`.../identity/probe1.mjs`、`probe2.mjs`；`.../install/probe1.mjs`、`probe2.mjs`、
`probe3.mjs`；卡片里另列 `probe-client-r39.mjs`、`probe-identity-*.mjs`、
`probe-panel-*.mjs`。`pnpm openspec:check` / `docs-links` / `verify:fast`。

**收手判断：** 23 张 ≥ 20；没有把 P3 写成 P2；收手。下一步只修卡，不再扩面。

## 下一轮计划（R42–R46，合同复核）

> 2026-11-18 晚：R39–R41 的 23 张卡已由修复波归档；换面，继续合同复核。
> 目标仍是“每个 confirmed 有 contract/spec/test 坐标”，不以数量压过合同。

| 轮 | 面 | 首批入口 |
|---|---|---|
| **R42** | run protocol 状态机 | `bsim advance/rerun/status/check`、phase gates、H0/H1/H2、history/iter、lock、CURRENT/ledger |
| **R43** | document grammar / gate parser | `document.mjs`、`md.mjs`、`gates/*`；注释、重复标题、case-fold、表格/围栏/CRLF/Unicode |
| **R44** | case 剩余 + CLI + server routes | adopt/migrate/export/import/archive；参数/JSON/exit；`/bizsim/*` 边界 |
| **R45** | preset/skill/run manual | presets、skills、scaffold、cordis/preset patch、terms/copy |
| **R46** | publish/trace/session | receipt、TRACE、session log、goal/child、check log |

规则沿用 R39：先合同坐标，再看证据；文档行为/加固降为观察；P3 不写 P2；
被合同杀掉的候选在 Round 留一行。证据落
`runtime/tmp/explore/contract-first-2/`。

## Round 42–46（2026-11-19，合同复核：protocol / parsers / case+CLI+routes / preset / publish）

**结果：20 张卡（3 P1 / 17 P2），全部 `fix: none`、`修就绪`，未修复。**
R42–R45 有 confirmed；R46 publish/trace 的 subagent 中途失败，没有产出，
本轮不写 publish 结论。

| 轮 | 面 | 卡 |
|---|---|---|
| **R42** | run protocol 状态机 | [BUG-165](../bugs/BUG-165-advance-toctou-lock-stale.md)（P1）、[BUG-166](../bugs/BUG-166-rerun-stale-comparison-round.md)、[BUG-167](../bugs/BUG-167-second-selection-replaces-set.md) |
| **R43** | document grammar / gate parser | [BUG-164](../bugs/BUG-164-html-comment-content-satisfies-gate.md)、[BUG-175](../bugs/BUG-175-h1-does-not-end-section.md)、[BUG-176](../bugs/BUG-176-escaped-pipe-cell-corrupted.md)、[BUG-182](../bugs/BUG-182-comment-heading-steals-section.md)、[BUG-183](../bugs/BUG-183-heading-level-ignored.md) |
| **R44** | case + CLI + server routes | [BUG-168](../bugs/BUG-168-export-out-symlink-bypass.md)、[BUG-169](../bugs/BUG-169-adopt-no-positional-cwd-move.md)（P1）、[BUG-170](../bugs/BUG-170-boolean-flag-eats-positional.md)、[BUG-171](../bugs/BUG-171-index-workspace-run-dir.md)、[BUG-172](../bugs/BUG-172-valueless-workspace-ignored.md)、[BUG-173](../bugs/BUG-173-purge-deletes-before-audit.md)、[BUG-174](../bugs/BUG-174-final-symlink-outside-case.md)（P1） |
| **R45** | preset / skill / run manual | [BUG-177](../bugs/BUG-177-h1-h2-card-contract-contradiction.md)、[BUG-178](../bugs/BUG-178-panel-brief-template-missing.md)、[BUG-179](../bugs/BUG-179-assessment-brief-markers-impossible.md)、[BUG-180](../bugs/BUG-180-basis-skill-missing-readiness.md)、[BUG-181](../bugs/BUG-181-candidate-route-dead-end.md) |
| **R46** | publish / trace / session | 未产出（subagent 失败）；不把未跑写成结论 |

**R42 关键：** 真 CLI + 锁。`BUG-165` 是 TOCTOU：advance 在锁外读 state，
park 后 holder 把 run 推到 basis，stale advance 仍把 phase 写成 framed，丢更新；
`BUG-166` 是 rerun 不清 comparison_round，新 iteration 被旧 set 卡在 simulated；
`BUG-167` 是单条 candidate_selection 替换 H1 set。

**R43 关键：** 真 `runGate`。`BUG-164` 注释里的 table/section 满足 gate；
`BUG-175` H1 不结束 H2，appendix 内容算进 Open gaps/Readiness；
`BUG-176` trailing `\|` 被 splitRow 破坏；`BUG-182` 注释 heading 触发 G8/抢表；
`BUG-183` `###`/`####` 满足 `##` requirement。

**R44 关键：** 真 CLI + 真 route handler。`BUG-168` symlink `--out` 绕过
inside-case；`BUG-169` adopt 缺 positional 回退 cwd + `--move` 删除该 run；
`BUG-170` boolean flag 吞下一个 positional；`BUG-171` list/index 把 run 当
workspace；`BUG-172` 无值 `--workspace` 回退 ancestor；`BUG-173` purge 先删后
audit；`BUG-174` `/bizsim/final` 跟随 symlink 出 case，POST/HEAD 也 200。

**R45 关键：** shipped 文本 vs gate。`BUG-177` H1/H2 一张/两张/三张三套说法；
`BUG-178` panel gate 指向不存在的 brief 模板；`BUG-179` synthesize 要求
ASSESSMENT 里“keep”模板/skill 都没给的 brief marker；`BUG-180` basis skill
不命名 `## Readiness Summary`/`source_id`/Coverage 列；`BUG-181` candidate route
没有 advance 到 candidates/validated。

**合同复核杀掉 / 降为观察：**

- parser C5 delimiter width、C6 closing fence info、C8 indented heading：P3/契约
  未定，不开卡；C4 已由 BUG-183 覆盖。
- case #8 adopt root symlink 的 raw EEXIST：P3 观察。
- preset #6 deliver 的 “step 2b” 不存在、#7 COMMUNICATION.md 不在 manual
  drift、#8 simulate 对 quick_review 也要求 panel：P3 观察。
- run protocol 的 `decide` row-before-state 非原子、rerun archive 非事务、
  closed 后 candidates-route 的 idempotent advance：unverified，不开卡。
- R46 publish/trace 未跑；不写 PASS/FAIL。

**实跑：** `runtime/tmp/explore/contract-first-2/` 下
`run-protocol/probe-*.mjs`、`parsers/probe-*.mjs`、`presets/init*`、
`case-cli-routes/README.md`；`pnpm openspec:check` / `docs-links` / `verify:fast`。

**收手判断：** 20 张 ≥ 20；3 P1 / 17 P2；没有把 P3 写成 P2；收手。

## 未决问题

1. **gate-input census 的最终形态**：R32 已产出 `runtime/tmp/explore/tree-audit/gate-inputs.json`
   （157 项输入，0 missing；retired 列表按“不应存在”排除）。是否把它钉成仓库内的基线或一个
   `gate-input` 守卫，仍是 open，由后续修复者决定；本卡不先写守卫。
2. **census 的 case-name 维度**：R33 已回答 55/55 suite 的用例名不变（`r33-case-diff.json`），
   当前没有需要加 case-name baseline 的 defect；census 维持 path/lane/`test(` 数。
3. **redirect 的内容身份**：R34 已确认 → [BUG-101](../bugs/BUG-101-surface-redirect-identity.md)；
   修复 owner `checks/gates/surface.mjs` + `docs/surface-redirects.md`。
4. **无 frozen 引用的 retired path**：R34 观察；`surface` 对 5 行无 frozen 引用只给 warning，
   无 frozen 引用的 move 可从两表消失。owner `checks`，未开卡。
5. **正文数字**：live 174（50/76/47/1）/ 1416 tests；`docs/testing.md:55` 172（49/75/47/1）/
   1382；`docs/evaluation.md:24` 173，且 `evaluation.md:68` 说 “does not restate” 又 restate。
   P3 观察，owner `docs`，未开卡。
6. **B5 语义（原卡 #4）**：H0 之后设置页只读是“当前 run 不可改”还是“页面整体禁用”。仍是
   run-settings 面唯一开放问题，owner 用户；本卡不再为它排轮。
7. **旧卡真归档**：本轮用“改名 + 历史段”保留原文，没有搬进 `_backlog/_archive/`；
   搬一个链接密集的卡本身就是一次新搬动。若以后要真归档，另做一次带引用跟随的移动。
8. **`verify:fast` 的 pack 盲区**：R35 已确认 fast 跳过 `pack-artifact`/`pack-install`，
   两步重切窗口仍在；是接受为 documented tradeoff 还是加一条 pre-commit 提示，由 owner
   `release` 定。
9. **`054833c` 的逐 hunk allowlist**：R33-H1 仍是 `unverified`；本轮没有把 130 个非 0/0
   全部归类。后续要审这次 move 的语义，先补这一项。

10. **N5 的取舍**：client source 是否继续随 tarball 发布（source-mode vs minimal artifact）、
    `bsim start` 的 `.ts` 分支是删掉还是声明一个可安装的 loader、run-local resolver 是否读
    `state.created_with` 选 pack——三者的产品取舍由修复者决定；本卡只报缺口，不改产品。

## 下一步（R32–R46 已完成）

- R32–R35：见 `## Round 32–35`；6 张 P2 卡（BUG-096..101）已由后续修复波归档；5 条观察
  留 owner。
- R36：见 `## Round 36`；10 张 P2 卡（BUG-106..115）已由后续修复波归档；4 条 P3 观察
  留 owner。
- R37：见 `## Round 37`；10 张 P2 卡（BUG-120..129）已由后续修复波归档。
- R38：见 `## Round 38`；10 个候选里 3 张 P2 卡（BUG-131/136/139）保留，7 个被契约
  复核杀掉；3 张全部 `修就绪`、`fix: none`，未修复；1 个 unverified（PAX/GNU tar）。
- R39–R41：见 `## Round 39–41`；**23 张 P2 卡**（140–145、147–163；146 被合同
  复核杀掉），全部 `修就绪`、`fix: none`，未修复；3 个 P3 观察 + 1 个弱契约。
- R42–R46：见 `## Round 42–46`；**20 张卡（3 P1 / 17 P2）**（164–183），全部
  `修就绪`、`fix: none`，未修复；R46 publish/trace 未产出；P3 观察见 Round。
- 停止，不修；如果继续：parser C5/C6/C8（P3）、adopt root symlink EEXIST（P3）、
  deliver step 2b / COMMUNICATION drift / simulate panel（P3）、decide 非原子
  （unverified）、publish/trace（未跑）、PAX/GNU tar、`054833c` allowlist。
- 收口前：`pnpm backlog:status` 无阻塞；`pnpm openspec:check` PASS；按 0-change
  `已结 --review` 关闭，不把“抓到卡”写成“已修复”，也不写“没有副作用”。

## 方案与取舍

**S1（采用）· 一张 0-change 探索卡 + 每轮假设表 + 独立 bug 卡**

- 本卡只做探索与证据；发现缺陷另开 bug 卡，修复走各自的 fix change。
- 0-change 的理由：探索本身不产生产品契约；写成 change 会把“找副作用”和“修副作用”
  混在一个批准边界里，也会让未跑面看起来像已交付。

**S2 · 继续按 M1–M6 排轮**

- 否决。M1/M2 已被 census / path-owned lane / 精确 proof title 覆盖；M6 的 pending
  migration 已作废归档。继续排轮会重打旧面，漏掉 11-16/17 的新面。

**S3 · 先补一个永久 gate-input census，再做探索**

- 否决（作为前置）。census 是探索的候选产物，不是前提；先写守卫会把“应该钉什么”
  当成已知，漏掉 redirect 内容、docs 数字、交付窗口这些还没测的面。

**S4 · 把旧卡整体搬进 `_backlog/_archive/`**

- 本轮不做。旧卡 1,292 行、链接密集；搬它本身会制造一次新的引用搬动（正是本卡要
  审的副作用）。旧轮原文保留在本文件 `## 历史`，文件名改掉、20 张归档卡指针跟随；
  如果以后要真归档，另做一次带引用跟随的移动。

**关键取舍：**

- **为什么用 worktree/副本而不是主树**：主树是活的工作面；对照必须取提交树/副本，
  否则 parent / child 差的不止搬动。
- **为什么按完整路径比较 JUnit**：`brief.e2e.mjs` 在多个目录同名；按 basename 会把
  两个套件合并，掩盖用例在两者间漂移。
- **为什么 N4 用 tarball 而不是 `link:`**：`link:` 是 dev 安装，不是用户交付；只有
  tarball → profile → doctor 能回答“装得上且路径还对”。
- **为什么不跑 live**：11-16/17 的搬动没有触及 `presets/` `scaffold/` `skills/`；
  keyless 足够。若 R35 发现 pack 内 skill 路径变化，再考虑一次小预算。

## 验收标准

- AC1: N1–N7 每面至少一轮，或逐项写“未跑 + 原因 + owner”；每轮有选面理由、假设表、
  实跑证据、逐格判决。
- AC2: 每格判决只能是 `confirmed / refuted / unverified`；confirmed 必须有 bug 卡或
  观察落点（owner）；unverified 必须写为什么没跑、下次从哪进。
- AC3: `054833c` 与 `3896165` 各自有 parent / child 证据：路径集合、lane、逐用例集合、
  内容 allowlist、redirect 映射五者至少三项；缺项写明原因。
- AC4: gate-input 矩阵覆盖每个带路径的 gate 输入，至少做“删/空一个输入”一次；
  `surface` / `doc-maps` / `docs-links` 的负例各至少一条红、一条绿；不红的缺口有
  owner 或 bug 卡。
- AC5: N4 在 HEAD 上跑一次 full `pnpm verify`（含 `pack-artifact` + `pack-install`），
  记录 `verify:fast` 的盲区、两步重切窗口、tarball/manual/assembled surface 的一致性；
  dev-home 证据标 local-only。
- AC6: 证据可在 `runtime/tmp/explore/tree-audit/` 复跑；本卡不改产品代码 / 测试 / 契约；
  收口按 0-change + review 关闭。
- AC7: N5 至少一轮；tarball / runtime import graph / installed profile 三者有证据；published
  dev docs、scaffold、resolver、`tsx` 的 confirmed 各有卡或观察；artifact 最小性有量化
  （bytes / %）。
- AC8: N6 至少一轮；产品 gate 的 empty/fenced 形状与修复下一格（dotfile glob、redirect
  product、flag-shaped path）各有 confirmed 卡或 refuted 记录；每张卡有单 gate/纯函数 repro。
- AC9: N7 至少一轮；export/import 的目录与 tar 完整性、archive/restore 的事务性、cockpit
  cases/projection 的降级错误各有 confirmed 卡或 refuted 记录；PAX/GNU 等未跑面写 owner。
- AC10: 每个 confirmed 候选有 contract/spec/test 坐标；被合同杀掉的候选有坐标并降为观察；
  不以数量目标压过合同。

## 关闭条件

- AC1–AC10 满足；N1–N7 每面有判决或未跑 owner；R39–R41 按计划执行或写明未跑；
  没有悬空的 FAIL。
- 所有 confirmed 已开 bug 卡或记录观察；P0/P1 卡有 `## 本该红的检查`；修复有
  `- 永久回归:`（若本卡期间有修复落地）。
- `pnpm backlog:status` 无本卡阻塞；`pnpm openspec:check` PASS；证据路径可复读。
- 审查记录齐后按 0-change 关闭；不把“抓到卡”写成“已修复”，也不写“没有副作用”。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: 本卡是探索性测试，只产生证据与 bug 卡，不产生产品契约或代码改动。
- not_split_because: 一个探索宪章 + 每轮追加；按面拆成多张卡会让「未跑面」和 owner 分散。
- landing_order: none

## 已结 BUG（run-settings 面，2026-11-13，历史）

R1 的三张 confirmed BUG 已修复并归档（change + card 同一 closeout）：

- [H0 语言](../bugs/BUG-015-h0-run-language-not-following-ui.md) →
  `run-language-at-h0`：接口 `locale` 记入 `_run-settings.json`，`bsim init`
  按 `--language` > `locale` > `zh` 解析并记录 provenance。
- [custom 与映射](../bugs/BUG-020-run-settings-custom-not-consumed.md) →
  `run-settings-custom-contract`：空 custom 400 + 行内错误；`named_human`
  可选；`POSTURE_MAP` 覆盖三枚举，`custom` → 最近合法枚举 + `note`。
- [入口标签](../bugs/BUG-021-run-settings-entry-label-static.md) →
  `run-settings-entry-pace`：入口按共享缓存渲染 `设置 · <档位>`，保存后即时更新。

（2026-11-13 时点）当时剩余面（X2 会话切换 / B5、X3 live H0、X5 export/import）
后来已由 Round 14–28 收口；上面的「先分诊 3 张 BUG」已完成。

## 落地关联

- change: none (none: 本卡是探索性测试，只产生证据与 bug 卡，不产生产品契约或代码改动；重复缺陷类已毕业至 `_backlog/_archive/issues/2026-11-21-preventive-single-owners.md` 与 `_backlog/_archive/issues/2026-11-21-keyless-llm-replay.md`，遵循 `_backlog/methods/bug-fix.md` 的 Exploratory exit 规则退出，不再续轮)
- AC1: Round 32–38 覆盖 N1–N7，Round 39–46 覆盖 N8–N10 与 protocol/parsers/case+CLI+routes/preset，R46 publish/trace 明确标明未产出；证据见本卡 `## Round 32–35`、`## Round 36`、`## Round 37`、`## Round 38`、`## Round 39–41`、`## Round 42–46` 及 `_backlog/_archive/bugs/BUG-096-dev-isolation-empty-scan.md` 等全部已修归档 bug 卡
- AC2: 每格判决均记为 `confirmed / refuted / unverified`，全部 confirmed 缺陷已开卡并修复归档（`_backlog/_archive/bugs/BUG-076-setup-proto-profile-loses-record.md` 至 `_backlog/_archive/bugs/BUG-183-heading-level-ignored.md`，当前 `_backlog/bugs/` 0 live），未跑项与观察已标明 owner
- AC3: `054833c` 与 `3896165` 的 parent/child 对照见本卡 `### R33（N2）· 搬动语义 / 用例集` 与 `runtime/tmp/explore/tree-audit/r33-case-diff.json`（55/55 suite 用例名一致；`054833c` 逐 hunk allowlist 显式记为 unverified + owner）
- AC4: gate-input 157 项扫描与空输入/目录 glob/redirect/install-manual 对抗探针见 `### R32（N1）`、`### R34（N3）`、`runtime/tmp/explore/tree-audit/gate-inputs.json` 与 `_backlog/_archive/bugs/BUG-096-dev-isolation-empty-scan.md`..`_backlog/_archive/bugs/BUG-101-surface-redirect-identity.md`
- AC5: HEAD 全量 `pnpm verify`（21 gates 含 `pack-artifact` / `pack-install`）及 `verify:fast` 盲区与 local-only dev-home 证据见 `### R35（N4）· 交付 / 已安装态` 与 `runtime/tmp/explore/tree-audit/full-verify.log`
- AC6: 本卡未修改产品代码/测试/契约，探针落 `runtime/tmp/explore/tree-audit/`，按 0-change 经 `pnpm backlog:move 2026-11-17-exploratory-tree-move --status 已结 --review user` 归档收口
- AC7: N5 runtime/development-time 分离证据（含 client source 166,681 B / 60.8% 量化与 import graph）见 `## Round 36`、`runtime/tmp/explore/runtime-boundary/probe.json` 与 `_backlog/_archive/bugs/BUG-106-runtime-client-source-in-pack.md`..`_backlog/_archive/bugs/BUG-115-setup-dev-link-advice.md`
- AC8: N6 产品 gate empty/fenced 与修复下一格单 gate 复现见 `## Round 37`、`runtime/tmp/explore/low-confidence/gate-empties.json` 与 `_backlog/_archive/bugs/BUG-120-assessment-empty-sections.md`..`_backlog/_archive/bugs/BUG-129-artifact-packed-doc-flag.md`
- AC9: N7 case lifecycle / cockpit read 边界与 PAX/GNU unverified 归属见 `## Round 38`、`runtime/tmp/explore/low-confidence-2/case-lifecycle.json` 与 `_backlog/_archive/bugs/BUG-131-archive-append-failure-after-move.md` / `_backlog/_archive/bugs/BUG-136-surface-same-basename-target.md` / `_backlog/_archive/bugs/BUG-139-restore-append-failure-after-move.md`
- AC10: 合同复核规则（先写 contract/spec/test 坐标、拒绝凑数、文档/加固项降观察）已在 `## Round 38`、`## Round 39–41`、`## Round 42–46` 落实，并由 `_backlog/methods/bug-fix.md` 与 `_backlog/_archive/issues/2026-11-21-preventive-single-owners.md` 固化类级毕业与退出机制
