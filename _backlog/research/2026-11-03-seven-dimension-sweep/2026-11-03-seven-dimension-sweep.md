---
topic: seven-dimension-sweep
intent: 第七维大扫除：以 fresh agent 视角评估七项，记录证据、已修与剩余风险。
---

# 第七维大扫除 — fresh-agent 审计（2026-11-03）

- date: 2026-11-03 (Asia/Shanghai)
- kind: **review snapshot**，不是权威；引用前先复跑
- scope: `vendor/`、`runs/`、`runtime/` 之外的全部 live carrier
- method: fresh agent 通读 + 实跑 + 真实页面/真实宿主观察；每个结论带命令或文件路径

## 总评

| # | 维度 | 发现时 | 本轮后 | 一句话 |
|---|---|---|---|---|
| 1 | 文档/代码结构与渐进披露 | A− | A− | 入口链、`Read when`/`See also`、锚点与地图守卫都在；验收页已上入口链，契约页历史与 `Read when` 守卫仍未做。 |
| 2 | 代码与测试的分层 | B+ | A− | client 拆为 14 个 parts（每个 ≤400 行），`client.js` 由 `pnpm build:client` 确定性生成并有 freshness/顺序/导出测试；13 个无消费者 export 内部化；`src → scripts` 0、0 环、地图守卫在。 |
| 3 | 文档-执行-验收整体结构 | B | A− | evaluation 79 行 + Status/Evidence/Owner；change 模板/ gate 有验收面与证据等级；CI 跑 coverage；closeout 已接。 |
| 4 | 上下文腐化/偏移 | **C** | A− | 规范残留/7 载体冲突/事实数字已修；archive REMOVED+RENAMED 守卫；CONTEXT 单表；新 D 行 ≤300 字符；历史 D 行冻结。 |
| 5 | 测试资产组织/覆盖/类型 | B | A− | 896 测试；3 次全量 85.97/85.99/85.98 分支稳定（RENAMED 守卫后 85.90）；CI 跑 coverage；负例矩阵、JUnit、cwd/地图/flaky 都修；Windows 仍显式未验。 |
| 6 | 反馈通路（日志/端到端/复现） | C+ | A− | `pnpm test:page:decision` 在 signed-in 重建 home 上 PASS（真实 `.bsim-doc`）；`session.mjs` 真实模型轮次 PASS；`--replay`/console fail/runs trace verdict/JUnit/verify report 齐。 |
| 7 | DSH 插件/发行版约定 | B+ | B+ | 安装→dump→boot→presets/client/meta 在 rc.2 与 rc.5 都验过；start/setup 已修，但未发布、无 hosted index，preset id/技能路径/engines 三个兼容风险仍在。 |

评分不是“考试分数”，是**fresh agent 到达正确改动的成本**。A− 表示“按入口链走即可，无需猜”；B 表示“能走通，但要先排掉矛盾或补背景”；C 表示“入口处就有错误权威，容易做错”。

## 实际跑过什么

| 检查 | 结果 |
|---|---|
| `pnpm verify` | PASS，15 gates；修复前有 4 条 hygiene session-id warning |
| `pnpm test` | PASS，852/852（修复前基线）；本轮收口 876/876 |
| `pnpm test:coverage` | **修复前 FAIL**：83.91% branch < 85%（vendor 被带进覆盖率）；**修复后 PASS**：95.58 行 / 85.03 分支 / 95.92 函数（875 tests） |
| `pnpm openspec:check` | PASS；archive 120 changes / 120 complete |
| `pnpm run release:smoke` | PASS（vendored rc.2）；`DSH_BIN=$(command -v dsh)`（rc.5）也 PASS |
| `pnpm test:page` / `probes/e2e/dom-replay.mjs` | 修复前 PASS 但用的是 33 键英文 stub；修复后 PASS，248 个真实 zh 键、无泄漏键、相对时间 |
| `DSH_BIN=... node probes/e2e/dsh-page.mjs` | 修复前立即失败（`setup --install` 已移除）；修复后能开到真实页面，但 session binding 仍失败（见 6） |
| `probes/e2e/session.mjs --no-overlays` | PASS：真实模型轮次、中文页、page↔session log 对得上（子代理实跑） |
| `bsim trace runs/case-haitai-lead` | 能出 1721 events/12 turns/7 tool errors；`check --gate trace` FAIL（legacy cwd-is-run） |
| `bsim setup --home <empty> --profile probecheck` | **创建了 profile 后**才报 “pack is not a profile layer”，且 JSON 打印 schema 1（实际存 2） |
| `bsim start --home <h> --dsh <fake>` | 修复前子进程没收到 `DSH_HOME`，会启动错误 home；修复后 PASS |

## 1. 文档与渐进披露

**成立。** `AGENTS.md` 只做路由（139 行）；`docs/00-index.md` 用“问题 → 读哪里”收口；23 个 docs 页全部有 `Read when` 与唯一 final `See also`，并由测试守住 footer；`tests/README` 与 `src/README` 都有“按关注点找”的地图；case manual 有 60 行/500 词预算测试。

**发现。**

- **P2** `docs/evaluation.md`（“什么算完成”）不在 `AGENTS.md`/`_backlog/AGENTS.md`/`openspec/AGENTS.md` 的任何入口链上；fresh agent 接受/关闭 change 时不会读到它。只被 `00-index` 和 `CHARTER` 的 See also 链到。
- **P2** 契约页混历史：`docs/evaluation.md` 180 行，真正的当前契约是 7–13 与 96–122 行，15–94、132–172 是 2026-10-25/26/27/28 的观察日志；`docs/guides/65-release.md` 的 “Current state” 含 pre-0.4.0 的 tag 考古；`docs/design/40-cockpit.md` 尾部是 dated UX 证据。
- **P2** `Read when` 没有守卫。`doc-structure.test.mjs` 只检查 `See also`；新加一页没有 `Read when` 也能过 CI。
- **P3** 两个“第一次读”的指令：`AGENTS.md:9` 说从这里开始；`00-index:3` 说 “start here after AGENTS”。顺序不矛盾，但两处都在抢“起点”。
- **P3** `docs/CONTEXT.md` 的 “Distribution vocabulary” 与 “Terminology ledger” 重复定义 11 个词，文件自己却说 ledger 是 single home。
- **已修** `00-index` 漏 `45-cockpit-copy`（上一轮）；本轮又发现 `80-case-data` 重复两次、`15-run-protocol-map` 仍写 “1,092-line spec”（实际 1,111），已去数字/去重。

## 2. 代码与测试的分层

**成立。** import 图 76 文件、246 条内部边、**0 环**；`src/lib` 不 import `scripts`；每个 gate 一文件；`cli.mjs` 只做命令表；`tests/lib` 按 `state/gates/evidence/case/host/cockpit/core` 分组，且 `doc-structure` 禁止平铺。

**发现。**

- **P2** `packages/bizsim-pack/src/client/client.js` 2431 行（全仓源码 24%）：dictionaries 503、primitives 96、host bridge 584、helpers 105、surfaces 930、registration 189。**不是** DSH 格式强制：vendor 允许 `require.async` chunk、DSH 自己的 client 包是 `src/client/` 多文件 + tsdown 单产物；这里是 “source-mode 无 build” 的后果。`dev/README.md` 记录 client build 当前被两个 vendor 包卡住，所以现在不可行动；可行动的是：section map 顺序写反（dictionaries → host bridge → primitives，实际 primitives 在前），且测试只 pin 了标题存在、没 pin 顺序。
- **P2** 两处 host→CLI 反向依赖：`src/cockpit/routes.mjs` → `scripts/bsim/env.mjs`；`src/cockpit/new-case.mjs` → `scripts/bsim/workspace.mjs`。没有环，但发布后的 host half 不能脱离 CLI 目录存在；`canonicalPath` 在 `src/lib/paths.mjs` 和 `scripts/bsim/env.mjs` 各有一份 17 行完全相同的实现（安全相关）。
- **P3** 13 个 export 只在定义文件内使用（`readCase`、`roundMetric`、`ARCHIVE_DIR`、`RECEIPT_SCHEMA` 等）；`module-surface` 只 pin 7 个模块，其余 lib 没有导出契约。
- **P3** `checks/gates/openspec.mjs` 722 行、`tests/checks/openspec-flow.test.mjs` 749 行，是 checks 里最大的两个平铺文件；前者可按 `backlog/card`、`archive`、`research`、`index` 拆，但当前无第二个消费者。
- **P3** `src/README` 只链 `scripts/bsim/commands/` 目录，没有 verb→file 映射；29 个 verb 分布在 19 个文件（`status` 在 `lifecycle.mjs`、`session` 在 `ledger.mjs`），找命令只能 grep。

## 3. 文档-执行-验收的整体结构

**成立。** `openspec/specs/` 是行为权威，docs 是解释，`_backlog` 是非权威；L0–L4 五个面各有最小检查；`pnpm verify`（结构）与 `pnpm test`（行为）分开；product gate 与 dev gate 分开。

**发现。**

- **P1** 验收不在变更流程里：五道门有“审查/验收”，但 `openspec/schemas/bizsim/templates/tasks.md` 的 Delivery Record 只有“实际跑了什么/未执行检查”，没有“验收面/证据等级”；`openspec:check` 也不校验。一个 change 可以归档而没人说它碰了哪个 L 面。
- **P1** CI 只跑 `pnpm verify` + `pnpm test`；`docs/evaluation.md` L0 把 `pnpm test:coverage` 列为 minimum check，但 CI 从不跑它，本地又是红的。
- **P2** face 表没有 Status / Evidence class / As of 列；“L4 是否绿”要靠读 5 段 dated 叙述推断。表里 L4 还说 clean single-session 是“更强的形式”，而 2026-10-28 已经有这样一次观察。
- **P2** owner 写的是 `repo gates`、`probes`、`release`、`tests`、`run` 这些组，不是可追问的页/人。
- **P2** `docs/evaluation.md` 的命令块是 `AGENTS.md` 与 `60-dev-loop` 的第三份拷贝。
- **已修** `tests/README` 补 `installation/` 行；覆盖率数字改为指向 `package.json`。

## 4. 上下文腐化/偏移

**这是本轮最重的发现：腐化已进规范层，不只是散文。**

- **P1（规范自相矛盾）** `openspec/specs/deployment/spec.md` 同时存在两套 setup 契约：
  - 第 10–56 行：setup 只记录、不安装、不写任何 profile 文件；`--install/--from-tarball/--link` 必须失败。
  - 第 405–436 行（旧）：`bsim setup` **创建/修复 profile、装 pack、加默认行**，还有 `--from-tarball` 建 profile 的 scenario。
  代码只实现第一套（`setup.mjs:83-90` 明确拒绝这些 flag）。更糟的是 `docs/spec-trace.md` 把旧要求映射到一个断言“profile patch byte-identical”的测试，**proof 与 requirement 相反**，违反 CHARTER §4。
  根因可定位：`openspec/changes/archive/2026-11-02-profile-ownership/` 的 delta 明确写了 `REMOVED: Setup can install a release tarball`，但主 spec 没删掉。**归档/同步漏了删除**，`openspec:check` 只校验形状，没发现残留。
- **P1（7 个载体漂移）** “setup 是否会创建 profile”在 README、68、65、pack README、D94、CHANGELOG 六处写“绝不创建”，代码却在 preflight 前创建；只有 66 写对。已按用户方向收口：**profile 是产品自己的命名组合，setup 可以在缺失时创建裸 web profile，但绝不装 pack、绝不写 row/patch**（见 D97）。
- **P1（pack README 写了一个不存在的 patch）** `packages/bizsim-pack/README.md` 说 bundle 插入 “preset registry default / subagent controls / tool-present”，并说 “dedicated setup adds Lead/Chinese/workspace-confinement rows”。实际 `cordis.patch.yml` 只插 3 行（HITL + 两个 Agent Teams），文件头自己还写着“不选默认、不插 tool-present”。已修。
- **P1（66 的 Profile mode）** `66-standalone.md` 的 “Profile mode” 段仍教 `--profile-mode dedicated`/`--confine-workspace`，与同页 63–68 行“没有 dedicated/shared mode”直接矛盾。已改为当前行为 + 历史说明。
- **P2** `65-release.md` 说 manifest 有 “npm-style bin path”（实际没有），说 release:smoke 用 `bsim setup --from-tarball`（实际 `dsh plugin add file:` + 裸 setup）；`50-run-state.md` 的 setup synopsis 仍带 `--from-tarball`。已修。
- **P2** `68-distribution.md` 的 `#4-deliberate-exceptions` 锚点失效（标题带括号），`docs-links` 只查文件、不查锚点。已把 67 的标题拆短并修好锚点；新增锚点守卫待做。
- **P2** 覆盖率 floor 在 `evaluation.md`/`tests/README` 写 75%，`package.json` 是 85%。两份文档互相一致、与代码不一致。已修。
- **P3** `docs/evaluation.md:135` 仍有一个 raw session id（hygiene warning）；4 条 warning 长期存在。
- **P3** `docs/00-index` 把 `80-case-data` 列两次；`15-run-protocol-map` 的 1,092 行计数过期。已修。

**结论：** 不是全仓腐化，而是 **“事实写在多个散文载体里 + 归档只加不删”**。D95 的 docs-conformance 修的是“有 detector 的短语”，规范层的删除与跨载体语义没有 detector。

## 5. 测试资产

**成立。** 875 个 keyless 测试（本轮前 852）；类型覆盖 unit/contract/CLI/installation/dev-gate/live probe/real DOM；CLI 序列真的 spawn `bsim`；安装测试用 temp `DSH_HOME`；“no directory created”“state unchanged”这类副作用断言常见；16 个 run gate 都有负例（record gate 的负例走 structure gate，算间接）。

**发现。**

- **P1（已修）** `pnpm test:coverage` 红：vendor `plugin-market-index/src/index.ts` 通过 `tests/checks/market-index.test.mjs` 的子进程继承 `NODE_V8_COVERAGE`，以 41.5% branch 进入总账，把 85.06 拖到 83.91。已在子进程清 `NODE_V8_COVERAGE`；又补了 pack/manual/research/frame/trace/start/compat 的 error-path 测试，875 tests、85.01 branch。
- **P1** 文档 floor 75 vs 实际 85；已修，并改为“见 package.json”，避免再写死。
- **P2（已修）** 6 个 contract 测试用 `path.resolve('packages/...')`，从 `/tmp` 跑会 ENOENT，与 `tests/README` “works from any cwd” 相反。已改 `at(...)`，`portable-paths` 增加禁令。
- **P2（已修）** 测试地图有三洞：`tests/README` 漏 `installation/`；`tests/lib/README` 把 `comparison-round` 放进 `state/`（实际在 `gates/`）；`src/client/README` 把 `tests/lib/cockpit.test.mjs` 写成平铺（实际在 `cockpit/`）。已补 group/目录/inline 路径守卫。
- **P2** `locale-default.test.mjs` 只有两个 `doesNotMatch`，删掉 `client.js` 也能过；`cockpit-documents` 用 key-echo 的 `t`，不渲染真实 zh 字典。真实字典渲染此前无人守（本轮 DOM gate 补上）。
- **P3** `market-index.test.mjs` 有 `assert.equal(x !== undefined, true)` 的存在性断言；`cockpit-client` pin 源码字面量（MAX_CASE_PATHS、fetch list），是 invariant 不是 behavior。
- **P3** `tests/lib/` 55 个 suite、7 组；`tests/checks/openspec-flow.test.mjs` 749 行是最大测试文件。

## 6. 反馈通路

**成立的部分。** `probes/e2e/session.mjs` 真的驱动真实 GUI + Chrome + 模型，页面答案与 session log 的 cwd/preset 能对上；`bsim trace --events` 能从同一份 log 重放 turn/tool/answer；`bsim check` 失败会 append `logs/checks.md`；probe 报告有 dated copy 和 failure PNG。

**发现。**

- **P0（已修）** 唯一的 CI 页面证据 `dom-replay` 是**假的**：它注入 33 个手写英文 `t`，而产品注册 248 个 zh 键 / 257 个 en 键；从不调用 `ctx.locale.register`，从不渲染 zh；自带 `.bsim-table` CSS 覆盖产品样式；只截 756×413 的首屏。它的产物里明明出现未翻译键 `view.answerInComposer`，report 仍 `ok:true`（只 grep `undefined|[object Object]`）。这是“stub 截图洗白信心”。本轮改为：启动真实 `apply(ctx)` 捕获字典、默认 zh 渲染、断中文 copy、断无泄漏键、断相对时间、900×1800 全页截图、写 dated report。
- **P1（已修一半）** `probes/e2e/dsh-page.mjs` 在 HEAD 直接死：调用已删除的 `bsim setup --install --link`，在 `writeSession` 之前退出，不留 report/PNG；`tests/README`、`probes/e2e/README`、CI `workflow_dispatch` 都把它当可用路径。本轮把安装改为 `dsh plugin add link:` + 裸 setup，并把 fixture 从“cwd=run”改成“cwd=project + working-directory=run”；现在能开到真实页面；`POST /bizsim/session/enter` 对页面自己创建的 live blank session 返回 200，说明绑定路由可用；但该 blank session 落在 **Add API Key / Sign in** onboarding 后面，Decision tab 仍不可达。gate 仍红，**不谎报通过**；阻塞点已从“我们的安装/绑定”缩小到“host onboarding”。
- **P1（已修）** `traceRun` 的 `cwdMismatch` 仍用 `cwd === runDir` 判断；D90 后 cwd 是 project、workingDirectory 是 run，所以**正确的 session 被标成 “another directory”**，而 `check --gate trace` 实际 PASS。已改为按 workspace/legacy 判断；本地 green reference `runtime/trace-green-20261103` 的 `check --gate trace` PASS、trace 显示 `this case`。
- **P1** 16 个 dev run 的 trace 全红：9 个 linked session 都是 legacy `cwd == runDir`、7 个 unlinked；`bsim trace` 仍把 legacy 写成 “session cwd: this case”，只有 `check --gate trace` 说失败。一个 agent 读 trace 会以为当前 case 是好的。
- **P1** `pnpm verify` / `pnpm test` 失败只写 stdout，无 durable artifact；`pack-install` 的 `profile-smoke` 在 `finally` 删掉失败现场（只有 `--keep` 保留）。`page-replay` 的 report 没有 argv/ports/chrome；`dom-replay` 修复前覆盖唯一 report，修复后走 dated。
- **P2** `page-replay` 报告收集了 console exceptions 但从不写入；30s CDP 超时一律提示 “install Chrome”，Chrome 已装（profile lock）时误导。
- **P2** `session.mjs` 默认用 remembered workspace（run dir），于是生成新式 trace gate 拒绝的 legacy session；`00-index:17` 仍指向它。
- **P2** `checks/release/windows-canary.mjs` 在 HEAD 调 `setup --install`，且后面用未定义的 `data` 变量；CI 里 `continue-on-error: true`，所以永远静默。已修 setup 调用、index/migrate 的 `data` 与 run_id。
- **P3** `bsim trace` 的 `TRACE.md` 不记录 `DSH_HOME`；同一 case 在错误 home 下会显示 “no session log linked”，读起来像没有 log。

## 7. DSH 插件/发行版约定

**成立。** 在 rc.2（vendored）与 rc.5（PATH）上实跑：`pnpm pack` → 建 profile → `dsh plugin add file:<tgz>` → `--dump-config` 出现 3 个 host 行 + 5 个 preset 行 → Web boot 打印 token URL → `__DSH_BOOT__` 有 pack 行、combo 200 → `readPluginMeta` 返回双语 title/description/icon 无 error → `bsim uninstall` 删 record、`dsh plugin remove` 删依赖与 bundle、case 仍在。bundle 只有 `- insert:`，六个 patch 文件是一个有序层；`!!js baseUrl` 解析到 profile 根。没有 `bin`、没有第二个 installer。

**发现。**

- **P1** 未发布：`npm view dsh-bizsim-pack` E404，Plugins-page/Discover 的 registry 路径不可用；README 同时说“粘贴本仓 raw URL”和“仓库还没有 index”。tarball 路径可用，但生态闭环未完成。
- **P1（已修）** `bsim start --home <h>` 只设 `BSIM_WORKSPACE`，不设 `DSH_HOME`；子进程会启动默认/全局 home，或报 profile 不存在。已修 + 测试。
- **P1（已修）** `bsim setup` 在 preflight 前创建 profile，且 `--json` 打印 `schema: 1` 而 registry 存 schema 2。已改为打印实际写入的 record；profile 创建保留为“裸 profile bootstrap”（D97）。
- **P2** `uninstall --legacy-rows` 仍写 profile patch（`uninstall.mjs:65`），与 68 “never edits a profile patch” 冲突；opt-in、文档 67 有解释，但仍是第二 writer。
- **P2** preset `config.id` 用全局名 `lead/analyst/...`；另一个 pack 也发 `lead` 会让 preset 声明加载失败。建议 namespace `bizsim-lead` 并同步 client/doctor/tests。
- **P2** `!!js` 的 `bundledSkillDir` 硬编码 `<profile>/node_modules/dsh-bizsim-pack/...`；alias/in-box/不同布局会静默得到空 skill root（skill-filesystem 只 warning）。建议 host half 暴露包目录或在启动时验证。
- **P2** `engines.dsh` 只有 floor（`>=0.2.1-rc.2`），而 vendor 建议 `>=0.2.0 <0.3.0`，rc.5 会执行 engines 拒绝；`checks/gates/pack.mjs:23` 用字符串 `includes` 判断上限，`>=0.2.1-rc.20`（实际不含 rc.2）也能过。这是“兼容性声明不诚实”的风险，不是当前安装失败。
- **P3** `dsh.client.inject` 漏 `@deepseek-ai/dsh-client-locale`（client 实际 inject `locale`），多了 `dsh-api-workspace-controller`（不是五个服务的 provider）。只是信息字段，不阻塞。
- **P3** client 在 priority -1 覆盖 host brand slot；public/reversible，但是 host-wide rebrand，未文档化。
- **已修** `windows-canary` 的 `setup --install` 与未定义 `data`；`dsh-page` 的安装路径。

## 2026-11-03 事故：probe 清理删掉了 dev home

- `dsh-page --dsh-home` 把 `root` 设成 `path.dirname(home)`；成功收尾时 `rmSync(root)` 把整个 gitignored `runtime/` 删了。dev home 的 credentials/sessions、local evidence、当轮 DOM 截图和 report 一起丢失。
- 已 `git checkout -- runtime` 恢复 tracked 的 `runtime/README.md` 与 `.gitkeep`；tracked 仓库未受影响。dev home 内容不可从仓库恢复。
- 已修：只有临时 root 才删；`explicitHome` 永不删。新增静态回归测试。
- 删除前那次 signed-in page 曾 `ok:true`，但截图/report 已不在，**不再作为可引用证据**；`pnpm test:page:decision` 需要 signed-in home 才能重跑。

## 根因（不是单点）

1. **规范归档只加不删。** profile-ownership 的 delta 明确 REMOVED，主 spec 仍残留；`openspec:check` 校验形状，不校验“delta 的 REMOVED 是否真的不在主 spec”。
2. **事实写在多个散文载体，守卫只抓短语。** “setup 不创建 profile”在 7 处；一处代码变化，六处没跟上。短语 guard 能抓 retired word，抓不到语义反转。
3. **证据打在 stub/body 上，而不是真实 surface。** DOM gate 用自造字典和自造 CSS，报告仍绿；page-replay 第二代修了 surface，但字典层没修。
4. **反馈工具没有“失败现场”策略。** verify/test 只 stdout；profile-smoke 删失败 home；dsh-page 在 setup 就死、没有 report。
5. **地图是手工的，且只查存在不查归属。** tests/lib 分组、client section 顺序、锚点、`Read when` 都没有 guard。

## 本轮已落地（已验证/待全量）

| 修复 | 文件 | 验证 |
|---|---|---|
| DOM gate 用真实 registry 字典、zh 默认、无泄漏键、相对时间、全页截图、dated report | `probes/e2e/dom-replay.mjs` | 实跑 PASS（248 键，zh，无 `view.*` 泄漏） |
| Decision view 用相对时间，raw ISO 留在 `time[title]` | `src/client/client.js` + `tests/contracts/cockpit-documents.test.mjs` | 9/9 |
| `bsim start` 传 `DSH_HOME` | `scripts/bsim/commands/start.mjs` + `tests/cli/start.test.mjs` | 4/4 |
| `bsim setup` 打印实际写入的 record（不再 schema 1） | `scripts/bsim/commands/setup.mjs` | 27/27 |
| 删除已归档 REMOVED 的旧 setup 安装要求；补 D97 | `openspec/specs/deployment/spec.md`、`docs/spec-trace.md`、`docs/decisions.md` | `openspec:check` PASS；spec-trace 3/3 |
| pack README / 66 / 68 / 65 / 50 的 setup、patch rows、bin、from-tarball、profile-mode 失真 | 对应 docs | `pnpm verify` |
| 67 锚点可解析 | `docs/guides/67-dsh-pack-conformance.md` | 锚点检查脚本 |
| 覆盖率：清 vendor 子进程 coverage；补 pack/manual/research/frame/trace/start/compat 的 error-path 测试；文档 floor 改 85 并指向 package.json | `tests/checks/market-index.test.mjs`、多个测试、`docs/evaluation.md`、`tests/README.md` | `pnpm test:coverage` PASS（95.58/85.03/95.92，875） |
| 归档 REMOVED 守卫：delta 删除的 requirement 若仍在主 spec 就红 | `checks/gates/openspec.mjs` + `tests/checks/openspec-flow.test.mjs` | 单测；`pnpm openspec:check` PASS |
| 并发 create 的 flaky 断言：`.new-<slug>.claim` 被误算 staging；改为只数目录 | `tests/lib/cockpit/new-case.test.mjs` | 单测 3 次 + 全量 869 |
| 入口链接上验收页；evaluation 加 2026-11-03 status；L4 表述对齐 | `AGENTS.md`、`docs/evaluation.md` | `pnpm verify`（140 行预算） |
| 4 条 hygiene session-id warning 清零 | `docs/evaluation.md`、归档研究、fixture | `pnpm verify` 无 warning |
| trace 的 cwd/workingDirectory 判定修正；新增本地 green reference | `src/lib/trace.mjs`、`tests/lib/evidence/trace.test.mjs` | `check --gate trace` PASS；trace 显示 `this case` |
| `dsh-page` 安装改 host 命令；fixture 改 project/run 身份 | `probes/e2e/dsh-page.mjs` | 能到真实页面；session 绑定仍红 |
| `windows-canary` 安装/索引/migrate 修复 | `checks/release/windows-canary.mjs` | 仅静态（win32 才能跑） |
| tests/lib 地图补 installation 行、surface 描述、00-index 去重 | `tests/README.md`、`docs/00-index.md` | `pnpm verify` |

## 第二轮补强（2026-11-03 续）

第一轮把“最重要的红”变成绿之后，第二轮只做可验证的探针/守卫，不再扩大产品行为：

| 修复 | 文件 | 验证 |
|---|---|---|
| contract 测试不再从 cwd 解析仓库路径；`portable-paths` 增加 `path.resolve('packages/...')` 禁令 | 6 个 contract 测试、`tests/cli/commands-errors.test.mjs`、`tests/checks/portable-paths.test.mjs` | 从 `/tmp` 跑 43/43；全量 |
| `tests/lib` 地图按 group 校验、`tests/README` 目录表校验、inline `tests/...` 路径校验 | `tests/contracts/doc-structure.test.mjs`；修正 `comparison-round` 分组与 client README 路径 | 9/9 |
| `bsim trace` 对 legacy `cwd == runDir` 明确写 “check --gate trace fails”，不再只写 “this case” | `packages/bizsim-pack/src/lib/trace.mjs` | 18/18（新增用例） |
| `page-replay` report 记录 argv / dshBin / profile / overlays / chrome / ports / exceptions | `probes/e2e/page-replay.mjs` | 语法 + 真实 probe 失败路径（仍 red，但证据完整） |
| `profile-smoke` 失败时保留 temp home 并打印路径，不再删失败现场 | `checks/release/profile-smoke.mjs` | release:smoke PASS；失败路径静态审查 |
| `pnpm verify` 每次写 `runtime/reports/verify/<ISO>.json` 与 `latest.json` | `checks/verify/verify.mjs` | verify PASS，报告路径已打印 |
| `pnpm test` / `test:coverage` 同时写 JUnit 报告 `runtime/reports/test/junit.xml` | `package.json`、`pretest`/`pretest:coverage` | `pnpm test` 875 pass；文件已生成 |
| `docs-links` 校验 Markdown heading anchor，不再只查文件存在 | `checks/gates/docs-links.mjs` + `tests/checks/repo-gates.test.mjs` | 19/19；全仓 verify PASS |
| `checks/README` 补 `dev-parity`；client section map 顺序修正并 pin | `checks/README.md`、`client.js`、`client/README.md`、`cockpit-client.test.mjs` | 22/22 |
| 去重安全相关的 `canonicalPath`：`scripts/bsim/env.mjs` 改为 import `src/lib/paths.mjs` | `scripts/bsim/env.mjs`、`src/lib/paths.mjs` | setup/home 测试 17/17 |
| workspace/run-set 解析移入 `src/lib/workspace.mjs`，`scripts/bsim/workspace.mjs` 只 re-export；cockpit 不再反向 import CLI | `src/lib/workspace.mjs`、`scripts/bsim/workspace.mjs`、`src/cockpit/new-case.mjs` | new-case/runs/read-path 33/33；verify |
| setup-record 的读路径（home/profile/setup.json）移入 `src/lib/setup-record.mjs`；`routes` 不再 import `scripts` | `src/lib/setup-record.mjs`、`scripts/bsim/env.mjs`、`src/cockpit/routes.mjs` | setup/setup-data/installation 44/44；`src -> scripts` 边 0 |
| `host-boundary` 增加“host half 不得 import CLI tree”的守卫 | `checks/gates/host-boundary.mjs`、`tests/checks/repo-gates.test.mjs` | 负例通过；verify |

## 最终验证（2026-11-03）

| 命令 | 结果 |
|---|---|
| `pnpm verify` | PASS，15 gates，无 warning |
| `pnpm test:coverage` | PASS，876/876；95.58 行 / 85.03 分支 / 95.92 函数；JUnit 已落盘 |
| `node probes/e2e/dom-replay.mjs` | PASS：真实 248 键 zh 字典、无泄漏键、相对时间、900×1800 全页 |
| `pnpm run release:smoke` | PASS：profile/shared/standalone 三段 |
| `pnpm openspec:check` | PASS（含 research shape 与 REMOVED 守卫） |
| `pnpm test:page:dsh` | **仍 FAIL**：真实页面可开，但 rc.5 的 `?session=` 无 live agent；已在 probes README 记录 known limit |
| `bsim check --gate trace`（green reference） | PASS；`runtime/trace-green-20261103`，trace 显示 `this case` |

## 仍然开放（按优先级）

1. **P1 页面证据闭环**：`dsh-page` 的 `?session=` 解析在 rc.5 仍返回 no-run。需要按 D90 让 fixture 真正绑定（或使用 `POST /bizsim/session/enter`），然后让 CI 在 PR 上跑 `test:page:dsh`；否则“真实页面”仍只是手动观察。
2. **P1（已补）归档守卫**：`removedRequirementErrors` 已把“delta 的 REMOVED 仍在主 spec”变成红；仍建议加一条 MODIFIED/ADDED 的应用检查（当前只覆盖 REMOVED）。
3. **P1 反馈现场**：`pnpm verify`/`pnpm test` 写 `runtime/reports/<ISO>.json`（gate 结果、argv、log tail）；`profile-smoke` 失败保留 temp home；`page-replay` report 记录 argv/ports/chrome；`TRACE.md` 标出 legacy cwd 与 gate verdict。
4. **P2 DSH 兼容性**：给 `engines.dsh` 加上限（用 semver 判断，不 `includes`），或加 host capability preflight；在 preflight/CI 用实际 `dsh` 跑 smoke；preset id namespace；skill root 启动时验证。
5. **P2 代码 seam（已收口）**：`canonicalPath` 去重；workspace 与 setup-record 读路径都移入 `src/lib`；`src -> scripts` import 边为 0。写路径（`writeSetup`/`removeSetup`）仍由 CLI 拥有，这是有意的 host/CLI 分工。
6. **P2 测试地图**：group 归属、`tests/README` 目录表、inline 路径、`path.resolve('` 已补；仍未补 `Read when` 守卫与“覆盖 floor 与 package.json 一致”的守卫。
7. **P2 发布**：发布 0.4.0、host `market-index.json`、把 URL 写进 README；在此之前不要让人以为 Discover 可用。
8. **P3 结构**：`evaluation.md` 拆成“当前契约 + 历史指针”；`CONTEXT.md` 去重；`checks/gates/openspec.mjs` 拆分。

## 诚实边界

- 本轮没有做 L4 真人 walkthrough（T-023），也没有把 `dsh-page` 修绿；页面证据仍分“真实页面可开”与“Decision 文档可证”两件事。
- `pnpm test:coverage` 的绿色依赖本轮补的 error-path 测试；它不是“产品质量”的证明。
- `windows-canary` 只做了静态修复，未在 Windows 实跑。
- `bsim start` 修复只证了子进程收到 `DSH_HOME`，没有证真实 profile 能启动。
- 评分是审计判断，不是用户验收；`D97` 与 spec 删除需要人复核。

## See also

- 入口：[AGENTS](../../../AGENTS.md)、[00-index](../../../docs/00-index.md)
- 验收：[evaluation](../../../docs/evaluation.md)、[spec-trace](../../../docs/spec-trace.md)
- 反馈：[70-feedback-and-traces](../../../docs/design/70-feedback-and-traces.md)、[probes](../../../probes/README.md)
- 发行：[68-distribution](../../../docs/guides/68-distribution.md)、[67-conformance](../../../docs/guides/67-dsh-pack-conformance.md)
- 上一轮：[2026-10-28 second sweep](../../_archive/research/2026-10-28-six-dimension-second-sweep/README.md)
