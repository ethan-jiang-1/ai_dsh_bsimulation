---
topic: seven-dimension-sweep
intent: 第二轮 fresh-agent 复核：不信任上一轮自评，重新实跑七维、给分、列 gap 与本轮已落地项。
---

# 第二轮 fresh-agent 复核（2026-11-03）

- date: 2026-11-03 (Asia/Shanghai)
- kind: **review snapshot**，不是权威；引用前先复跑
- baseline: `6731bfe`（上一轮收口）→ 中途被另一写入方提交 `d79c2ff`
- method: 四个独立 read-only 子代理（DSH 约定 / 测试资产 / 反馈通路 / 腐化扫描）+ 本机实跑

## 我实际跑了什么

| 检查 | 结果 |
|---|---|
| `pnpm verify` | PASS，15 gates（改动前后各一次） |
| `pnpm test` | PASS，899/899，114s；改动后见下 |
| `pnpm test:coverage` | PASS 95.78/85.96/96.02（**口径问题见 D5**） |
| `pnpm openspec:check` | PASS |
| `node probes/e2e/dom-replay.mjs` | PASS：248 个真实 zh 字典键、900×1800 全页截图、无泄漏键 |
| `node probes/e2e/dsh-page.mjs --dsh-bin $(command -v dsh)` | **FAIL**，但已越过 onboarding：真实页面、真实面板；停在 empty state（`400 session-p3a has no live agent`） |
| `node checks/release/upgrade-smoke.mjs` | `6731bfe` 上 **红**（`bsim init <dir>` 旧签名）；`d79c2ff` 后 **PASS** |
| `git status` 观察 | 08:39 与 08:47 各出现一次非本会话写入，后者被提交为 `d79c2ff` |

## 七维评分（A/B 制）

| # | 维度 | 上轮自评 | 本轮复核 | 一句话 |
|---|---|---|---|---|
| 1 | 文档/代码结构与渐进披露 | A− | **A−** | 入口链、`Read when`、question→doc 地图、doc 预算门都在；两处错路由已改为指向真答问的页。 |
| 2 | 代码与测试分层 | A− | **A−** | 0 环、client 14 parts 生成 + freshness 测试；测试侧重复样板与层次错位仍在。 |
| 3 | 文档-执行-验收结构 | A− | **A−** | 验收面/证据等级进了模板与 gate；验收陈述与 README 曾互相矛盾（已修）。 |
| 4 | 上下文腐化/偏移 | A− | **B+ → A−** | 规范反向与术语双家都已修；两处路由仍答非所问（见 D1）。 |
| 5 | 测试资产/覆盖/类型 | A− | **B+ → A−** | 覆盖率地板已改为只量 pack（96.11/85.14/97.05）并有守卫；client 仍未 instrument。 |
| 6 | 反馈通路 | A− | **B+ → A−** | 真实页面门 8/8 转绿且可归属；session log 的**保留策略**仍是待决项（见下）。 |
| 7 | DSH 插件/发行约定 | B+ | **B → B+** | 包形态真 DSH；web 面断言与 profile 覆盖已修，重复 Agent Teams 层仍开放。 |

评分口径不变：**fresh agent 到达正确改动的成本**。A− = 按入口链走即可；B = 能走通，但入口处要先排掉一个错误权威或补一层证据。

## 各维证据与 gap

### D1 A− —— 结构成立，两处路由答非所问

- `AGENTS.md:24`「you are running the product」→ `packages/bizsim-pack/scaffold/AGENTS.md`，那是 **case 内手册**（"You are in one case"），全文 0 次 `dsh --profile`；怎么跑在 `README.md:40-65` 与 `66-standalone.md`。
- `AGENTS.md:21` 承诺 `openspec/AGENTS.md` 讲 "artifact owners"，该文件 0 次 `owner`/`artifact`。
- 已修：`checks/README.md` gate 名单漏 `terms`；`probes/README.md` 把 10 个 e2e 脚本写成 2 个；`tests/helpers/README.md` 写 43 个 lib suite（实际 55）。

### D2 A− —— 代码分层好，测试样板重（round 3 已收敛）

- `src/client/client.js` 由 14 parts 生成，`client-parts` 断行级一致，顺序与前置 map 都被 pin。
- ~~gap：6 份相同 `write()`、11 份 `tempRoot()`~~ → **已修（round 3）**：`tests/helpers/paths.mjs` 成为唯一来源，11 个 `tests/checks` suite 改为导入；`backlog-new` 那份其实是"迷你仓库"构造器，改名为 `fixtureRepo()`，README 写明两者不可混名。剩余：5 份 `freshRun()` 是不同语义的本地 fixture（非重复），19/55 个 `tests/lib` suite 仍 spawn CLI，71/126 suite 没有 per-file map。
- gap：`checks/gates/openspec.mjs` 790 行 + `tests/checks/openspec-flow.test.mjs` 789 行仍是最大平铺文件。

### D3 A− —— 验收进流程，陈述要对账

- `openspec/schemas/bizsim/templates/tasks.md` 的 `验收面`/`证据等级` 由 `checks/gates/openspec.mjs:399-408` 校验。
- 已修：`README.md:37` 说"page/real-session probe 不可用、不主张页面证据"，与 `docs/evaluation.md:9` 的 L1 `green (controlled)`、`snapshots/visual/e2e-turn.png` 三方矛盾；改为与实测一致（真实页面可达，停在 empty state；L4 未收集）。

### D4 B+ —— 腐化集中在权威层

- **P1 规范与决策反向**：`openspec/specs/distribution/spec.md:148-155,162-172` 要求 `engines.dsh` **只能有下限**、并要求 gate **拒绝上限**；而 `checks/gates/pack.mjs:28`、`tests/checks/tag-manifest.test.mjs:35`、manifest、D98 全是"带上限"。按 `00-index` 的 precedence，照规范做的 agent 会把 verify 改红。`docs/spec-trace.md:63` 的 proof cell 还指向一个与引擎范围无关的测试。
- **P1 术语双家**：`docs/CONTEXT.md:88-93` 自称唯一登记处；`checks/terms.mjs:13-33` 拦 19 个词，登记册只有 13 个，其中 4 个全仓 0 次出现。
- 已修：`_dist/安装手册.md:32` + 生成器 `export-dist.mjs:106` 的"（只有下限，没有上限）"自相矛盾；手册与生成器的"DSH 没有命令级回滚"（vendor 在兼容性拒绝时会恢复 manifest/lockfile）；`65-release.md:195` 的 `0.3.0` 示例；client 注释"three sidebar tabs"（实际四个）。
- 观察（非腐化，是过期）：上一轮把 `dsh-page` 的阻塞点写成 "host onboarding"，本轮实测已越过 onboarding，停在 empty state。回看旧结论要以新证据为准。

### D5 B+ —— 覆盖率地板是自指的

- 126 suite / 899 test；16/16 product gate 有真负例；`docs/spec-trace.md` 147 测试行 + 3 行 `human:`，抽 10 行 10/10 文件名与标题对得上。
- **P1**：`pnpm test:coverage` 把 ~17.6k 行、~100% 的测试代码一起计入，所以 95.8/86.0/96.0 是"命令的数"。同一批测试只算非测试源码是 92.0/**82.1**/95.2——分支会跌破 85；只算 pack 是 96.1/85.3/97.1（余量 0.3pp）。`src/client/client.js` 从不进 instrument（以文本加载）。
- 已修：`tests/README.md` 写明口径与三个数，禁止把配置数当源码覆盖率引用。
- gap：无 source-scoped floor；无 suite-discovery 守卫（新增一个不在 glob 里的测试目录会静默不跑）。

### D6 B+ —— 现场有，可复现性没有

- 成立：`pnpm verify` 写 `runtime/reports/verify/<ISO>.json`；`pnpm test` 写 JUnit；`dom-replay` 用真实字典渲染真实 zh 页并截图；`page-replay` 失败留 `<out>.failed.png` + 带 argv/chrome/ports 的 report；`bsim check` FAIL 追加 `logs/checks.md`。
- **P1** 8/8 个已链接 session 的 run，`bsim trace` 都解析不到 log（dev home 被清理过一次），派生 `TRACE.md` 反而成了唯一残留，且没有生成时间 → 旧投影看起来像新。
- **P1** `bsim trace --orphans` 按 **run 目录**匹配 `header.cwd`，而 D90 之后合法 session 的 cwd 是**项目 workspace** → 它只能看见 gate 会拒绝的 legacy session，文档里的清理通路形同虚设。
- **已修（round 3）** 真实页面结论不可归属 + 页面证据为红：见下节。
- 已修：orphans 改为按 workspace 匹配并排除"绑定到别的 run"的 session（+ 新用例）；`TRACE.md` 加 `- generated:`；`runAllGates` 不再让 gate 抛异常穿到报告写入之前（崩溃也要落报告，`+ tests/checks/verify-entry.test.mjs`）；report 加 `finishedAt`/`crashedGates`。

### D6 round 3 —— 真实页面门从红转绿，结论可归属

`probes/e2e/dsh-page.mjs` 在 `dsh` 0.2.1-rc.5 上 **8/8 checks 通过**，产出一张真实宿主的决策简报截图。关键不是"以前也能开页面"，而是阻塞点被正确定位并绕开：

- **根因**：probe 点的是**回放用的 fixture session**，它没有 live agent，`POST /bizsim/session/enter` 返回 `400 no live agent`，所以决策视图只能是空状态；页面自己建的那个 live session 反而绑上了（200），却没人打开它。
- **修法**：`page-replay` 新增 `--new-session`（点页面自己的 New session，拿到可绑定的 live session），`dsh-page` 不再点 fixture；断言改成 locale 稳定的 `FINAL`（简报里的动作标识，`zh/en` 都不翻译），并修掉"已经直出文档却报 tab not found"的假错误。
- **归属**：`dsh-page` 与 `decision-signedin` 各自独立输出目录；跑前删 `report.json`、跑后校验 mtime 新鲜度（`fresh` 成为一条 check）；摘要写 `dsh-page-report.json` + `dsh-page-reports/<ISO>.json` 双份。
- 守卫：`tests/checks/probe-report.test.mjs` 6 例，钉住"两个 wrapper 不共享目录""陈旧报告必须被丢弃""必须走 live session 而不是 fixture""期待值必须是可翻译无关的标识"。

### D7 B —— 包形态对，发行层有三处 major

- 成立：`dsh.bundle.patch`、preset 作为 patch row、`bundledSkillDir`、`exports["./client"]` + `dsh.client`、icon + `locale/*.json` meta、`engines.dsh` 上下限——都在 vendor 真实代码里有对应 reader；`dsh plugin remove` 后 case 仍在。
- **major** 文档说 tarball 安装"写依赖前就拒绝"，实际 vendor 对 registry/path 才 preflight，tarball 是**装完再回滚**。
- ~~**major** `dsh plugin add` 先于建 profile 时没有 Web 面；`bsim doctor` 从不检查 web provider~~ → 已修（`doctor` 的 `web-surface`）。
- ~~**major** `--from-default-profile` 会替换已存在的 profile 目录~~ → 已修（`setup` 对非空非-profile 目录先拒绝）。
- **仍开放** 与官方 `agent-team-profile` 重复的 `agent-team`/`tool-agent-team` 行 + 自定"二选一"规则。
- ~~**minor** `!!js bundledSkillDir` 硬编码路径落空时只 warning~~ → 已修（`doctor` 的 `skill-root`，round 3）。
- 其他：与官方 `agent-team-profile` 重复插 `agent-team`/`tool-agent-team` 行并自定"二选一"规则；`$DSH_HOME/bizsim/setup.json` 是私有命名空间；`uninstall --legacy-rows` 会写用户 patch；未发布（见 round 3 的产物证据）；preset `config.id` 仍用全局名 `lead`。

## 本轮已落地（都已跑过）

| 修复 | 文件 | 证据 |
|---|---|---|
| orphans 按 workspace 匹配、排除别的 run | `src/lib/trace.mjs` | `trace-run.test.mjs` 新增 1 例；21/21 |
| `TRACE.md` 记录生成时间 | `src/lib/trace.mjs` | trace 测试 21/21 |
| gate 崩溃也落报告，带 `finishedAt`/`crashedGates`/`durationMs` | `checks/gates/index.mjs`、`checks/verify/verify.mjs` | 新增 `tests/checks/verify-entry.test.mjs` 3 例 |
| 安装手册引擎范围自相矛盾 | `_dist/安装手册.md`、`checks/release/export-dist.mjs` | `pnpm verify`（release/terms/docs-links） |
| 手册"没有命令级回滚"改为"成功后无回滚 + 被拒不回滚由 DSH 负责" | 同上 | `manual-shape` 4 断言仍绿 |
| README 的页面证据陈述与 evaluation/实测对齐 | `README.md` | `pnpm verify` |
| 覆盖率口径写清（命令数 vs 源码数） | `tests/README.md` | `pnpm verify`（process gate 预算） |
| gate 名单、e2e 清单、lib suite 数、release tag 示例、client 注释 | `checks/README.md`、`probes/README.md`、`tests/helpers/README.md`、`65-release.md`、`client/parts/60-registration.js` | `client-parts` 24/24；`pnpm verify` |

## 仍然开放（按性价比排序）

**第二轮收口更新（同日）：** 下面第 1、2 项已落地，评分因此上移。

| 项 | 状态 | 证据 |
|---|---|---|
| 1. 规范 ↔ D98 对账 | **已落地** | change `distribution-engine-range-bounded` 已归档；spec 从"只能有下限"改为"`>=0.2.1-rc.2 <0.3.0` 的受测区间"；新增 `tests/checks/engine-range-authority.test.mjs`（2 例）把规范文本与 manifest 绑死；`docs/spec-trace.md:63` 改指真 proof；卡片已 `已修` 归档 |
| 2. 覆盖率改源码口径 | **已落地** | `test:coverage` 加 `--test-coverage-include='packages/bizsim-pack/**'`；实测 **96.11/85.14/97.05** PASS；新增 `tests/checks/coverage-scope.test.mjs`（3 例）禁止回退到全量口径；`tests/README.md` 写明"量的是 pack，client 未 instrument，分支是约束边（85.14 vs 85）"；顺带补了 plan gate 的空表负例（`candidate-plan.test.mjs`，plan.mjs:42-44 此前无覆盖） |

评分更新：**D4 → A−**、**D5 → A−**（术语登记册与覆盖率口径都已并轨并有守卫）、**D6 → A−**（真实页面与归属已修）、**D7 → B+**。

1. ~~**规范 ↔ D98 对账**~~（已完成，见上）。
2. ~~**覆盖率地板改成源码口径**~~（已完成，见上；分支余量 0.14pp，是刻意的约束边）。
3. **真实页面结论可归属 + 可复现**（D6 P1）。每个 probe 独立输出目录、`dsh-page` 校验 report 新鲜度、让 fixture session 能被 bind（或改用页面自建的 live session 做 Decision 视图）。
4. **session log 的耐久策略**（D6 P1）。现在只有指针；home 一清，执行证据就没了。要不要在 close 时把"症状摘要"固化进 run（而不是复制日志）需要决策。
5. **D7 三处 major**：doctor 断言 web provider + start 拒绝非 web profile；`setup` 对已存在 profile 目录一律拒绝 `--from-default-profile`；`agent-team` 行改为依赖官方 bundle 或按 `startedBundles` 守卫。
6. **术语登记册并轨**（D4 P1）：把 gate 的 19 个词补进 `CONTEXT.md`，或删掉 4 个全仓 0 引用的幽灵词。
7. **测试样板收敛**（D2）：一份 `write()`、一份 `tempRoot()`、一份 `freshRun()`；把 spawn CLI 的 suite 移到 `tests/cli/`。
8. **AGENTS.md 两处路由**（D1）：`openspec/AGENTS.md` 补 artifact owner 段；"running the product" 改指 `README#install` / `66-standalone`。

## 操作风险（非仓库内容）

审计期间观察到**同一 workspace 有第二个写入方**：08:39 staged `checks/release/upgrade-smoke.mjs`，08:47 提交 `d79c2ff`。本轮据此把改动限制在互不重叠的小文件，并在提交前重跑 verify/test。任何"我刚改的文件怎么变了"都应先怀疑并发写入，而不是自己的记忆。

## See also

- 上一轮正文：[2026-11-03-seven-dimension-sweep.md](2026-11-03-seven-dimension-sweep.md)
- 上一轮计划：[a-minus-plan.md](a-minus-plan.md)

## Round 3（同日续）

| 项 | 结果 | 证据 |
|---|---|---|
| D2 测试样板 | **已收敛** | `write()`/`tempRoot()` 收进 `tests/helpers/paths.mjs`，11 个 `tests/checks` suite 改为导入；`backlog-new` 的"迷你仓库"构造器改名 `fixtureRepo()`；`tests/helpers/README.md` 写明规则 |
| D7 发布面 | **产物可发布、本地无法真正 publish** | `npm pack --dry-run` 在 pack 目录通过：164 files / 209.7 kB / 无自动修正、无 private 拒绝；`pnpm export-dist` 重新生成 `_dist/`（tarball + 手册，digest 已更新），使交付物与 HEAD 一致。**阻塞在环境**：`~/.npm/_cacache` 是 root-owned，`npm` 直接跑会 `EPERM`；本轮用 `--cache /tmp/...` 绕过。真正的 registry 发布仍缺凭据/授权 |
| D7 重复 Agent Teams 层 | 仍开放 | 需要拍板：依赖官方 `agent-team-profile` 还是按 `startedBundles` 条件禁用 |
| D7 skill root 静默落空 | **已修** | `bsim doctor` 新增 `skill-root`；`tests/cli/setup.test.mjs` 16 pass（删掉 fake pack 的 skills → `FAIL skill-root`） |

回归：`pnpm verify` 15 gates PASS、`pnpm test` 916/916、`pnpm openspec:check` PASS。

## Round 4（同日续）

| 项 | 结果 | 证据 |
|---|---|---|
| 文档内联路径腐化 | **有 detector 了** | `docs-links` 新增"反引号里的仓库路径必须解析"（根目录 / 本文档目录 / pack 根三选一），archive 目录豁免历史。首跑抓出 2 处真死链并修好：`65-release` 的 `tests/lib/*host-publish.test.mjs`（旧写法）→ `tests/lib/host/…`；`tests/fixtures/brief/README.md` 的 `tests/lib/*artifact-gates.test.mjs`（旧写法）→ `tests/lib/gates/…` |
| D2 suite 发现 | **有 detector 了** | `tests/checks/suite-discovery.test.mjs`：`tests/**` 里任何不被五个 glob 命中的 `.test.mjs` 都会红（"写了测试但 CI 从不跑"） |
| 覆盖 | +3 负例 | `repo-gates` 24 pass（内联路径死链、archive 豁免）、`suite-discovery` 2 pass |

回归：`pnpm verify` 15 gates PASS、`pnpm test` 921/921、`pnpm openspec:check` PASS。

## Round 5（同日续）

| 项 | 结果 | 证据 |
|---|---|---|
| "哪个目录是 workspace" 三份实现 | **合成一份 + 拒绝 run set** | 新 `workspaceOfInput(value, source)`：目录不存在/非目录/是 run set 且不是 workspace → 报错并给父目录；`list`/`index`/… 与 `doctor` 都用它。以前 `bsim list --workspace runs` 给出 `(no runs)` 假空、`doctor` 还 PASS 一个不存在的 `runs/runs`。change `workspace-of-input` 已归档 |
| 观察 | 修 bug 时先犯后纠 | 第一版返回 canonical 路径，把 macOS 的 `/var/...` 改写成 `/private/var/...`；两个既有 read-path 测试立刻抓到，改为"比较用 canonical、回答保留用户拼写"，design.md 记了这条 |

回归：`pnpm verify` 15 gates PASS、`pnpm test` 924/924、`pnpm openspec:check` PASS。

## Round 6（同日续）

| 项 | 结果 | 证据 |
|---|---|---|
| 写路径同病 | **已修** | `init --workspace <runSet>` 会创建 `<runSet>/runs/case-x` 这种平行 run set（实测复现）。判据抽成 `refuseRunSet`，`assertWorkspace`（init/setup/adopt/new-case 五入口共用）与 `workspaceOfInput` 都调它；change `workspace-writes-refuse-run-set` 已归档 |
| 教训 | 同一个判据被写在两个函数里 | 上一轮只修了读路径的 `workspaceOfInput`，写路径的 `assertWorkspace` 没接——"同一问题、两处实现"是本仓库反复出现的腐化形态（第三次了：workspace 三份、terms 双家、现在这个） |

回归：`pnpm verify` 15 gates PASS、`pnpm test` 926/926、`pnpm openspec:check` PASS。

## Round 7（同日续）

| 项 | 结果 | 证据 |
|---|---|---|
| DSH 侧的"假空" | **已修** | DSH 的 workspace 注册只要求"是已存在目录、按 canonical 去重"（`workspace/workspace/src/index.ts:236-246,510-513`），没有任何父子规则——所以用户可以把 `<project>/runs` 注册成 workspace。读路由现在返回 `code: run-set-as-workspace` + 父目录；三个面板显示"这个工作区是 runs 目录本身，不是项目目录"并给出要打开的项目路径。change `run-set-workspace-reads-as-empty` 已归档 |
| 归属写清 | **已写** | `CONTEXT-MAP.md` 的 shared words：**"BizSim rule, not a host rule"**——DSH 接受任何目录做 workspace，run set 不是 workspace 是我们的产品约束 |
| 回到用户的问题 | 结论 | 这不是 DSH 的 practice：DSH 把 workspace 定义成"用户干活的 project directory"，自己的数据按 cwd 存在 home 里，从不往 workspace 里写东西；`<workspace>/runs/` 是 D89/D90 的可移植性选择，歧义因此由我们负责定义 |

回归：`pnpm verify` 15 gates PASS、`pnpm test` 927/927、`pnpm openspec:check` PASS。

## Round 8（同日续）

| 项 | 结果 | 证据 |
|---|---|---|
| 两个待决分叉落成卡 | **已建卡（推敲中）** | `2026-11-03-agent-team-layer-duplication`、`2026-11-03-session-log-retention`：问题、当前情况（含 vendor 证据：`insert` 不覆盖）、三条备选、验收标准 |
| 治理工具的 `pending` 状态不可表达 | **已修** | 方法文档允许 `change_count: pending`，但 `mapErrors` 要求每个字段非空，而 `carried_by: none` 又被判成"带着一个 change"——pending 卡必然红。`parseChangeMap` 现在把 `none/n-a/-/—` 归一成"缺席"，pending 可表达（+1 单测） |
| 复核页面通路 | **仍绿** | 客户端改动后重跑：`dsh-page` 8/8（真实宿主 + 截图）、`dom-replay` 8/8、字典 250 键无泄漏 |

回归：`pnpm verify` 15 gates PASS、`pnpm test` 全绿、`pnpm openspec:check` PASS。

## Round 9（同日续）

做法：把"同一个判断写在两处"从口头结论变成可扫描的检查——把非测试 code 里 **函数体归一化后哈希**，找出体同的重复实现。

| 项 | 结果 |
|---|---|
| 首扫 | 6 组重复函数体 |
| 已收 | 3 组：`checks/gates/openspec.mjs` 自己复制了 `section`/`field`/`tokens`（与 `checks/backlog/card.mjs` 同源）→ 改为 import，删掉 3 份副本；`cockpit/cases.mjs:questionOf` 与 `lib/pack.mjs:readQuestionSafe` 是同一个 try/catch 包装 → 收进 `lib/navigation.mjs:readQuestionSafe` |
| 未收 | 3 组都在 dev 工具里：4 份 release smoke 的 `run()`、3 份 probe 的 `portFree()`、2 份 `spawnGroup()`。它们不在门禁覆盖内，动它们的收益低于"改坏一个很少跑的脚本"的风险；记在这里，等哪天要动 release 脚本时一起收 |

**下次大扫除可以复用的检查**（一行思路，无需工具）：把函数体归一化后哈希，同一哈希出现两次就是候选；优先收"判据类"（parse/validate/resolve），后收"跑腿类"（spawn/port）。

回归：`pnpm verify` 15 gates PASS、`pnpm test` 全绿。

## Round 10（同日续）

### 端到端数据路径（临时 workspace 实跑）

`init → export → import → list → archive → restore → purge` 全跑了一遍（真 tar、真移动），结论是**没有发现说谎**：

| 检查 | 结果 |
|---|---|
| 导出/导入 | 导入到 `case-beta` 但保留 `run_id: case-alpha`，`list` 与 `INDEX.md` 都显式标 `[run_id: case-alpha]`（不伪装成同名） |
| 归档/恢复 | 归档移到 `.archive/case-beta__<ISO>`；恢复移回；恢复后再恢复 → `archived case not found`，退出码 2 |
| 坏 id 清理 | `purge --id nope` → 拒绝，退出码 2 |
| 导入到已存在目录 | 拒绝，退出码 2 |

（第一次看到"错误但 exit=0"是我把 `| tail` 的退出码当成了命令的——教训记下：**测退出码时不要走管道**。）

### 版本声明的真话

三处版本不一致：vendor 固定 `rc.2`、CI 的 `dsh-page` 装 `rc.3`、本机实测绿在 `rc.5`。
`rc.3` 是**谁都没验过的中间版本**。CI 改为装 **`engines.dsh` 的地板 `rc.2`**——理由：
如果 pack 在新 rc 上能挂、在自己的地板上挂不上，那个范围就是假的。`probes/e2e/README`
同步写明"CI 跑地板、开发者在自己的 home 跑当前版本"。

回归：`pnpm verify` 15 gates PASS。
