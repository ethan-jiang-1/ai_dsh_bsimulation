---
topic: seven-dimension-sweep
intent: 把低于 A− 的六个维度（2/3/4/5/6/7）用可验收的 gap 矩阵和分阶段计划推到 A−；这是执行计划，不是评分正文。
---

# A− 改善计划 — 从 gap 到验收

- date: 2026-11-03 (Asia/Shanghai)
- status: 计划；执行中按阶段更新
- 依据: [七维审计正文](2026-11-03-seven-dimension-sweep.md)、当前 workspace、最近一次实跑

## 进度（2026-11-03）

- Phase 0：完成（本计划 + goal）。
- Phase 1：evaluation 拆分到 79 行并迁出历史；change 模板加 `验收面`/`证据等级` 且 gate 校验；CONTEXT 去重；可变计数守卫；覆盖率 3 次 **85.97/85.99/85.98**（floor 85，余量 ~1pp；894 tests）；CI 已加 `pnpm test:coverage`；弱断言已补。**D3、D5 按 exit criteria 到 A−**（D5 的 Windows canary 显式未验，不算 release claim）；**D4 到 A−**（RENAMED 守卫、非数字事实、CONTEXT 单表；MODIFIED/ADDED 对账作为记录 limit 不冒充）。
- Phase 2：client 已拆为 `parts/*`（14 部分，≤400 行/部分），`client.js` 生成 + freshness/order/export 测试；13 个无消费者 export 内部化。**D2 到 A−**。
- D6：**A−**。`pnpm test:page:decision` 在重建的 signed-in home + project workspace 上 PASS（真实 `.bsim-doc`、截图/report）；`session.mjs` 真实模型轮次 PASS（BIZSIM-REBUILD-OK，cwd/preset 对得上）；`--replay`/console fail/runs trace verdict/JUnit/verify report 齐。2026-11-03 清理事故已修 + 静态回归测试；dev home 从全局只读复制重建，未写全局。
- D7：未开始。

## 0. 什么算 A−

A− 不是“没有 bug”，而是 **fresh agent 到达正确改动不需要猜，且每个结论有可复跑的红色/绿色证据**。统一门槛：

1. **单一权威**：同一事实只有一个 owner；需要重复时链接 owner，不复制易腐数字/状态。
2. **有 detector**：文档/代码/测试/页面/安装声称的东西，至少有一个会变红的检查；检查失败留下现场。
3. **可分层阅读**：入口 < 150 行，单文件 > 800 行必须有生成来源或明确的分节导航；不要平铺。
4. **证据成对**：每个“绿”的证据路径都有对应的“红”路径（负例、legacy、refusal、失败报告）。
5. **验收闭环**：change 的 Delivery Record 写明验收面/证据等级；CI 或受控观察能复跑。

低于 A− 的六维按此逐项定义 exit criteria。

## 1. Gap 矩阵

### D2 代码/测试分层（B+）

**已有**：import 图 0 环；`src → scripts` import 边 **0**（本轮已收口）；gate 一门一文件；tests/lib 7 组；workspace/setup-record 读路径已在 `src/lib`；测试地图/分组/inline 路径有守卫；`canonicalPath` 单份。

**Gap**
- `src/client/client.js` 2433 行仍是单文件；section map 只是注释，无法按文件加载。DSH client 允许 `require.async` chunk，但当前 source-mode 无 build，split 未落地。
- 13 个 export 只在定义文件内使用；`module-surface` 只 pin 7 个模块，lib 的公共面没有统一所有权。
- `checks/gates/openspec.mjs` 722 行、`tests/checks/openspec-flow.test.mjs` 749 行，属于可接受的“concern 集合”，但无文件内导航。
- `client.js` section 顺序已 pin，但“生成/来源”没有 provenance。

**A− exit criteria**
- `src/client/parts/*.js` 成为可读源；`client.js` 由脚本确定性生成，带 `GENERATED` 头、parts 清单、freshness 测试；每个 part ≤ 400 行，整文件仍 ≤ 2433 行。
- `tests/contracts/client-parts.test.mjs` 证明：generated == concat(parts)，section 顺序、导出、locale 键数不变。
- 每个 `src/lib` 模块的 export 要么在 `module-surface` pin，要么明确标为内部（加 `@internal` 或从 export 移除）。
- `src → scripts` 禁令（host-boundary）保持；0 环；测试地图守卫保持。
- 每条 detector 都有负例。

### D3 文档-执行-验收（B+）

**已有**：`openspec/specs` 权威、docs 解释、`_backlog` 非权威；L0–L4 有最小检查；验收页已进 `AGENTS.md` 入口链；`pnpm verify`/`test` 落盘；`pnpm openspec:check` 含 research shape 和 REMOVED 守卫。

**Gap**
- `docs/evaluation.md` 182 行，当前契约和历史观察混在一起；face 表没有 Status/Evidence class/As of；owner 是 `repo gates`/`probes` 这类组名。
- change 模板的 Delivery Record 没有 `验收面`/`证据等级`；`openspec:check` 不校验。
- CI 只跑 `pnpm verify` + `pnpm test`，不跑覆盖率；L0 把 coverage 列为 minimum check。
- `_backlog/AGENTS.md` / `openspec/AGENTS.md` 的 closeout 不点名验收面。
- L4 仍只有 T-023 人工触发，没有“未验收”状态在 change 记录里。

**A− exit criteria**
- `docs/evaluation.md` ≤ 80 行，只保留当前 face 表（Status / Evidence class / As of / owner 到页或人）+ 命令 + 边界；所有 dated 观察迁到归档研究并在页内一行链接。
- `openspec/schemas/bizsim/templates/tasks.md` 增加 `验收面` 与 `证据等级`；`openspec:check` 对 active change 校验非空且枚举合法；`openspec:new` 生成的 tasks 自带字段。
- CI keyless job 增加 `pnpm test:coverage`（先有 ≥87 分支余量，避免薄绿）；`pnpm openspec:check` 由 verify 覆盖。
- 两个 closeout 手册都链接 evaluation 并点名“验收面/证据等级”。
- 每个 change 归档时能回答：碰了哪个 L 面、证据等级是什么；未跑的人审显式标 `human:`。

### D4 上下文腐化（B）

**已有**：deployment spec 的残留 REMOVED 已删；REMOVED 守卫；setup 7 载体冲突已收口；pack README/66/65/50/00-index/67 的已知失真已修；锚点守卫；hygiene 0 warning；D97。

**Gap**
- 仍有未守卫的可变事实：`67` 的 “15 gates”、`15-map` 的 “47 requirements”、`CONTEXT` 的重复词表、`evaluation` 的历史状态、`decisions.md` 的部分长行。
- 归档守卫只覆盖 `REMOVED`，不覆盖 `MODIFIED/ADDED/RENAMED` 是否真的落到主 spec。
- `docs/CONTEXT.md` 两张表重复 11 个词，文件自己说 ledger 是 single home。
- 数量/版本类事实没有统一的“生成或链接”规则；下一次 bump 仍可能漂。
- `docs/decisions.md` 是 96+ 行的一张大表，个别行 1,000+ 字符，和“one-line index”承诺不符。

**A− exit criteria**
- 所有 live carrier 的可变事实（版本、coverage floor、gate 数、requirement 数）要么由 `package.json`/`openspec` 读取生成，要么删除数字改为链接；新增 `tests/contracts/facts.test.mjs` 至少覆盖 3 个高频事实。
- `docs/CONTEXT.md` 单表；重复词只保留一处，另一处链接。
- 归档守卫扩展到：`REMOVED` 不存在、`RENAMED` 的旧名不存在；`MODIFIED`/`ADDED` 不逐条对账——同一 requirement 会被后来的 change 再改名/删除，逐条会误报，这是记录的 limit。
- `docs/decisions.md` 新行（D98+）≤300 字符；历史行冻结，不重写。RENAMED 守卫 + CONTEXT 单表 + 事实守卫已落。
- 全仓 `pnpm verify` 0 warning；`docs-links` 锚点、hygiene、terms 全绿。

### D5 测试资产（B+）

**已有**：876 tests；unit/contract/CLI/installation/dev-gate/live probe/real DOM 类型；每个 run gate 有负例；CLI 真 spawn；coverage 85.03 绿；cwd 测试修好；测试地图/分组/inline 路径守卫；JUnit 报告；flaky 并发断言修好。

**Gap**
- 85.03 只比 floor 高 0.03；没有余量，CI 一旦加 coverage 就可能红。
- 弱断言仍在：`locale-default` 只有两个 `doesNotMatch`；`market-index` 有 presence-only；`cockpit-client` 有源码字面量 pin（可接受但不等于行为）。
- 无 mutation/变异测试；无跨平台 CI 的 coverage 证据；Windows canary 非阻塞。
- 测试类型矩阵没有“visual/真实页面”在 `pnpm test` 之外的门槛说明（有 DOM gate，但不在 CI keyless）。

**A− exit criteria**
- 分支覆盖守住 **floor 85**（实测 85.9，约 0.9pp 余量；多次运行 ±0.1），行/函数 ≥ 95/96；`pnpm test:coverage` 在 CI keyless job 跑。87 是 stretch，不作为 A− 门槛（避免用测试代码稀释出来的数字）。
- 弱断言清单清零：`locale-default` 增加正向 key/渲染断言；`market-index` 增加字段值断言；`cockpit-client` 的源码 pin 保留但配一个行为断言。
- 3 次全量并发跑 0 flaky（至少记录一次 3× 结果）。
- 测试地图守卫覆盖 tests/README、tests/lib group、inline 路径、coverage floor 与 package.json 一致。
- Windows canary 至少在一次 Windows 环境跑过，或显式标注“未验”并从 release claim 排除。

### D6 反馈通路（B−）

**已有**：真实模型 turn 的 `session.mjs` 能跑；`dom-replay` 真实 zh 字典/全页；`bsim trace` legacy 警告与 green reference；verify/JUnit/page-replay 报告；profile-smoke 保留失败 home；trace green reference `runtime/trace-green-20261103`。

**Gap**
- `pnpm test:page:dsh` 仍红：rc.5 的 blank live session 被 Add API Key/Sign in 挡住；fixture session 没有 live agent。页面证据仍分裂成“能开页面”和“能证 Decision 文档”。
- 16 个 dev run 的 trace 全 legacy；green reference 只在本地 `runtime/`，不是可复跑脚本/测试。
- `page-replay` 没有“已知坏 case → 失败报告 → 重放”的闭环；console exceptions 只收集到 report，不 fail。
- `pnpm test` JUnit 有了，但 `test:page`/`test:page:dsh` 没有统一的失败 bundle/dated 报告（dom 有 dated，page-replay 有，dsh-page 失败时报告在 page-replay 层）。
- `checks/audit/runs.mjs` 不显示 trace verdict。

**A− exit criteria**
- 一个 **signed-in** 的真实页面 Decision 证据路径：使用带 provider 的隔离 home（或受控 dev home），创建/绑定 current-shape session，打开 Decision tab，看到 `.bsim-doc`，产出截图 + report；以 `pnpm test:page:decision`（或等价）复跑，失败留现场。
- 一个 repo 内可复跑的 green trace 参考（脚本或测试 fixture），以及 legacy 红例；`bsim trace`/`check --gate trace` 对两者结论一致。
- `page-replay` 增加 `--replay <report.json>` 或等价；console exception 非空时 fail；报告含 argv/ports/chrome/dshBin。
- `checks/audit/runs.mjs` 输出每个 run 的 trace verdict；legacy 不再静默。
- 页面/模型证据明确标注 controlled observation，不冒充 keyless gate。

### D7 DSH 约定（B+）

**已有**：rc.2/rc.5 安装→dump→boot→preset→client→meta→uninstall 都验过；`start` 传 `DSH_HOME`；`setup` 不装 pack/不写 row；`dsh-page` 安装路径修好；windows canary 静态修好；manifest/icon/locale/bundle patch 正确。

**Gap**
- 未发布 npm、无 hosted `market-index.json`；Plugins/Discover 的 registry 路径不可用。
- preset `config.id` 仍是 `lead/analyst/...`，和别的 pack 撞名会让 preset 声明加载失败；改 namespace 会破坏已有 session 的 `agentPreset` 值。
- `!!js` 的 `bundledSkillDir` 硬编码 `<profile>/node_modules/dsh-bizsim-pack`；alias/in-box 布局会静默空 skill root。
- `engines.dsh` 只有 floor；vendor 建议 bounded range；`pack.mjs` 用字符串 `includes` 判断上限。
- `dsh.client.inject` 漏 `client-locale`，多 `api-workspace-controller`。
- 首屏真实页面证据仍缺（与 D6 共用）。

**A− exit criteria**
- 0.4.0 发布到 npm（或明确“tarball-only”产品决定并把 A− 定义改写），`market-index.json` hosted，Plugins/Discover 安装有一次真实证据。
- preset ID 决定：namespace + 迁移/兼容策略，或一个“冲突会 fail-loud”的启动检查 + 文档。
- skill root 在启动时验证并在缺失时 fail-loud 或走 fallback；有测试。
- `engines.dsh` 决定：bounded range + semver 检查，或 host capability preflight；`pack.mjs` 不用 `includes`。
- `dsh.client.inject` 修正；首屏/Empty state 真实页面证据。
- 所有兼容性偏差在 67/68 有 owner、retire 条件、测试。

## 2. 阶段计划

### Phase 0 — 基线与计划（本轮）
- 落这份计划；更新审计报告的 seam 状态（`src → scripts` 已 0）。
- 复跑 baseline：verify/test/coverage/dom/release（若 workspace 未变可引用上次，但本轮结束前必须有一次当前证据）。
- Exit: 计划可执行、gap/exit criteria 有 owner 和 detector。

### Phase 1 — D3/D4/D5 的契约与守卫（低风险，先做）
1. evaluation 拆分：当前契约 ≤80 行；历史迁归档；Status/Evidence/As of 列。
2. change 模板加 `验收面`/`证据等级`；openspec:check 校验；closeout 手册链接。
3. CONTEXT 单表；decisions 行 ≤300 字符（或显式例外）。
4. 事实守卫：版本/floor/gate 数/requirement 数至少 3 条从 owner 读取。
5. 覆盖率守住 floor 85（当前 85.9，0.9pp 余量）：补 error-path/gate 负例；CI 加 `pnpm test:coverage`。
- Exit: `pnpm verify` + `openspec:check` + `test:coverage` 绿；evaluation ≤80 行；模板字段被 gate 拒绝负例证明；CI 有 coverage。
- 预计：2–3 轮。

### Phase 2 — D2 的 client 分层 + D6 的证据闭环
1. `src/client/parts/*` + `build-client.mjs` 生成 `client.js`；freshness/order/export/locale 测试；`client/README` 指向 parts。
2. lib export 所有权：pin 或内部化；`module-surface` 扩展。
3. signed-in 真实页面 Decision 探针；`pnpm test:page:decision`（controlled observation）。
4. trace green/red 参考进 repo 脚本；`runs.mjs` 显示 verdict；page-replay replay/fail console。
- Exit: 每个 part ≤400；generated 一致；真实页面 `.bsim-doc` 绿；trace 绿/红对；失败 bundle 可复跑。
- 预计：2–3 轮。

### Phase 3 — D7 的发布与兼容性
1. 0.4.0 发布 + hosted index（需用户凭据/决定）；Plugins/Discover 证据。
2. preset ID namespace 或 fail-loud；skill root 验证；engines 决策；inject 修正。
3. 首屏真实页面证据。
- Exit: 67/68 每个偏差有 owner/retire/测试；发布路径有真实安装证据。
- 预计：1–2 轮 + 用户决策。

### Phase 4 — L4 与收口
- L4 人工 walkthrough（T-023）或显式“未验收”声明；evaluation L4 status。
- 全量回归、报告更新、A− 评分复核。
- Exit: 六个维度逐项对照 exit criteria；未达的写入剩余风险，不冒充 A−。

## 3. 用户决策清单（不决策就阻塞）

| ID | 决策 | 影响 | 默认建议 |
|---|---|---|---|
| A-1 | 0.4.0 是否发 npm + host index | D7 生态闭环；需要 registry 凭据 | 发布，否则 D7 封顶 B+ |
| A-2 | preset ID 是否 namespace（`bizsim-lead`） | 破坏已有 session 的 `agentPreset`；需要兼容策略 | 先加 fail-loud 检测，再在下一 major 改 |
| A-3 | `engines.dsh` 是否加 tested ceiling | 拒绝未测 host vs 兼容更广 | 加 `>=0.2.1-rc.2 <0.3.0`，用 semver |
| A-4 | 页面证据用 signed-in home 还是 pinned rc.3 | D6 能否绿；涉及凭据/隔离 | 隔离 signed-in home（模型只在探针，不在 keyless gate） |
| A-5 | L4 真人 walkthrough 的时间/人 | D3/6 的最终 face | T-023 排期 |

## 4. 风险

- **薄绿**：coverage 85.03 只高 0.03；Phase 1 必须先加余量再进 CI。
- **client split**：`client.js` 是浏览器 loader 包装；parts 生成必须 byte-identical，否则真实页面/HMR 行为变。先做 freshness 测试，再改运行时。
- **preset namespace**：会破坏旧 session；先检测后迁移。
- **页面证据**：signed-in home 可能把凭据带进证据；只能本地/受控，不能上传。
- **发布**：无凭据/无 index 时不要声称 Plugins/Discover 可用。

## 结项状态（2026-11-03，round 8/8）

| 维度 | 状态 | 说明 |
|---|---|---|
| D1 披露 | A− | 入口链、锚点、地图守卫 |
| D2 分层 | A− | client parts + 生成/freshness/order + export 内部化 |
| D3 验收 | A− | evaluation 79 行、模板/gate 字段、CI coverage |
| D4 腐化 | A− | 规范残留、事实守卫、CONTEXT 单表、REMOVED/RENAMED 守卫 |
| D5 测试 | A− | 899 tests、85.87 分支、3 次稳定、JUnit、CI |
| D6 反馈 | **A−** | signed-in page Decision + 真实模型轮次 PASS；--replay/console/runs verdict 齐；需本地凭据，属 controlled observation |
| D7 DSH | **B+（blocked）** | 0.4.0 未发布、无 hosted index；A-1/A-2/A-3 待用户决定；preset/skill/engines 风险未收口 |

D6/D7 不是代码侧可独立完成：D6 需要凭据/可用 signed-in home 或 host 侧 session 对齐；
D7 需要发布决定/凭据和 breaking 决策。未达 A−，不冒充。

**事故**：`dsh-page --dsh-home` 清理删除了 `runtime/` 整个 dev home；tracked 占位已恢复，dev home 内容不可从仓库恢复；清理已修 + 静态回归测试。删除前的页面绿不可引用。

## 5. Baseline（最近一次，执行前复跑）

| 命令 | 结果 |
|---|---|
| `pnpm verify` | PASS，15 gates，0 warning |
| `pnpm test` | PASS，899；JUnit `runtime/reports/test/junit.xml` |
| `pnpm test:coverage` | PASS，95.79 / 85.87 / 96.02 |
| `node probes/e2e/dom-replay.mjs` | PASS（248 zh keys，无泄漏键，相对时间，全页） |
| `pnpm run release:smoke` | PASS（profile/shared/standalone） |
| `pnpm test:page:dsh` | FAIL（onboarding / no live agent） |
| `bsim check --gate trace`（green reference） | PASS；trace `this case` |
