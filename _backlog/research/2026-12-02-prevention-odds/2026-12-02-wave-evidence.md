---
topic: prevention-odds
intent: 把 2026-12-02 探索波次的缺陷按"家族 / 复写的事实 / 本该红的检查 / 已有资产"逐卡定格，作为三笔前置投入的定量底座
---

# 12-02 波次证据：24 张卡、7 个家族、11 张绿着但盲的资产

## 0. 口径

- **卡群**：`BUG-337..356` 是探索会话当天开出的 20 张；研究期间修复轮又开出
  `BUG-357..360`，机制仍是同一批，所以本文按 **24 张**统计，但 357–360 单列，避免把
  "修复轮新发现"混进"探索命中率"。361–367 是下一波（release/upgrade/migrate），不在本文分母。
- **状态**：截至收笔（HEAD `5a025cf4`，2026-12-03 00:15），337/339/344/353/354/355 已归档
  （6 张）；357/358/359/360 `修就绪`；其余 14 张 `调查中`。
- **家族**：按"同一条规则/不变量被复写在哪些 owner"归并，不按目录或章程归并。F2 拆两面：
  F2a = launcher 报告宿主事实，F2b = 路由鉴权；两者最小资产不同。F6 含锁放置（344/358/360）
  与失败可诊断（359）两条规则，严格说应拆；本文暂合，因为最小资产都在 case 生命周期。
- **本该红的检查**：用 `openspec/methods/bug-fix.md` Step 3 的六分类
  （space / execution / type / entry / assertion / visibility）；一卡两面的取主类，副类在
  §3 说明。分类是判断，不是脚本输出；可复算项在 §6 给出命令。
- **证据来源**：逐卡读 `## 症状` / `## 根因` / `## 本该红的检查`；`_backlog/_archive/issues/2026-12-02-exploratory-bug-hunt-charters.md`
  的 306–336 根因分类；`probes/analyze/escape-rate.mjs --json`；`checks/mutants/baseline.json`；
  `checks/quality/coverage-baseline.json`。

## 1. 逐卡

| 卡 | 级 | 家族 | 被复写的事实（owner） | 本该红的检查（主/副） | 已有资产 | 状态 |
|---|---|---|---|---|---|---|
| 337 | P1 | F1 | 终态"不接受决策"集合；`projection.mjs::pendingHitl` 只复刻 `ledger.mjs::appendDecision` 三道门中的一道 | space / entry | 绿·盲 `probes/e2e/consistency.mjs` | 已修 |
| 338 | P2 | F2a | "这个 pid 是宿主"；`gui.sh::healthy()` 只信 `kill -0`+curl，不问端口归属 | entry / visibility | 无 | 调查中 |
| 339 | P1 | F2b | "这个调用方已授权"；`routes.mjs::registerCockpitRoutes` 不调用宿主 `requestRejection` | entry / space | 绿·盲 `tests/lib/cockpit/routes-adversarial.spec.mjs`（fake ctx 无 `connection`） | 已修 |
| 340 | P2 | F2a | "一个 dev home 只有一个宿主"；`gui.sh start` 覆盖单槽 `runtime/gui.state`，旧 pid 不报告 | entry / visibility | 无 | 调查中 |
| 341 | P1 | F4 | "所有席位同意"；`gates/panel.mjs::checkChairConsistency` 要英文 verdict token | space / assertion | 无（fixture 只有英文；合法中文反而判红） | 调查中 |
| 342 | P2 | F4 | 什么算"未填"；`gates/{frame,final}.mjs` 占位符词典只有英文 | space / assertion | 无 | 调查中 |
| 343 | P1 | F4 | 一个数字的含义；`lib/calc.mjs` 归一化假设 en `,`=千分位 `.`=小数点 | type / assertion | 绿·盲 `bsim check --gate scenario`（`1481.47` 被判 PASS） | 调查中 |
| 344 | P1 | F6 | 哪些操作持 case 锁；`case-archive.mjs` 采样 `.bsim.lock`，不调 `state.mjs::withLock` | entry / assertion | 绿·盲 `tests/cli/concurrency.e2e.mjs`（只测 writer×archive 成功） | 已修 |
| 345 | P1 | F3 | 哪些 session 是候选；`childSessionCandidates` 的桶回退 vs `subagent/catalog` 作用域 | space / assertion | 绿·盲（335 的"有界"断言只覆盖 catalog 路径） | 调查中 |
| 346 | P2 | F3 | "这个 session 属于本 workspace"；`findWorkspaceSessions` 先整份解压再按 cwd 丢弃 | assertion / space（可归 space） | 无（`forEachSessionHeadEvent` 已存在未用） | 调查中 |
| 347 | P2 | F3 | 桶过滤；`trajectory-diagnose.mjs::loadBucketTree` 全量解压后才过滤 | visibility / assertion | 绿·盲 `probe:surface-audit` | 调查中 |
| 348 | P1 | F2a | "这个 state 只描述自己的宿主"；`runtime/gui.log` 固定路径被多个 launcher 共用 | entry / assertion | 无 | 调查中 |
| 349 | P2 | F2a | "这个路径是 workspace"；`gui.sh` 只用 `-d`，不复用 `workspace.mjs::qualifiesAsWorkspace` | entry / assertion | 无（判据存在但没人消费） | 调查中 |
| 350 | P2 | F2a | "这是调用方的 reach"；`permissionEffective` 用一个可写目录样本推断 | visibility / type | 无 | 调查中 |
| 351 | P2 | F5 | "坏 artifact 只坏自己那一段"；`buildProjection` 让 `GrammarError G18` 冒出路由 | space / entry | 绿·盲 `probes/e2e/consistency.mjs`（只读正常 bundle） | 调查中 |
| 352 | P2 | F4 | 决策类型词表；`dictionaries-{zh,en}.mjs` 重列 `ledger.mjs::DECISION_TYPES` 的子集 | visibility / space | 绿·盲 `tests/contracts/cockpit-client.spec.mjs`（只查静态 `tr()` 键） | 调查中 |
| 353 | P1 | F1 | 哪些决策可记；`pendingHitl` 手写 phase 阶梯 vs `DECISION_PHASES`+`decisionRejection` | assertion / space | 绿·盲 `probes/e2e/consistency.mjs` | 已修 |
| 354 | P2 | F1 | 同一条规则，检查器自己抄了一份；`consistency.mjs::hitlIsTerminal` | assertion / space | 错（资产本身就是缺陷） | 已修 |
| 355 | P2 | F1 | "block 请求还开着吗"；`ledger.mjs::pendingBlockRequest` 读的 FEEDBACK 行写者从不关闭 | assertion / space | 无 | 已修 |
| 356 | P2 | F3 | 坏 session vs 坏 group；group 循环缺 session 级 `try/catch` | space / assertion | 无（差分只覆盖坏日志） | 调查中 |
| 357 | P2 | F1 | 下一步该记什么；`navigation.mjs::nextAction` 与 `phaseSkill`（`src/lib/`）用 if 链重推，不问 `decisionRejection` | 未填（P2 允许） | 无 | 修就绪 |
| 358 | P1 | F6 | 哪些操作持 case 锁；`restoreCase`/`purgeCase` 与 `archiveCase` 共用 `withCaseMove`，锁只加在后者调用点 | entry / space | 绿·盲 `tests/cli/concurrency.e2e.mjs`（writer×archive 有，writer×restore/purge 无） | 修就绪 |
| 359 | P2 | F6 | 失败方的可读性；`withLock`/`readState` 把"路径中途消失"报成裸 `ENOENT` | space / type | 绿·盲（用例只断言归档成功，不验失败文案） | 修就绪 |
| 360 | P2 | F6 | 归档后清锁的异常安全；`archiveCase` 的删除不在 `finally`，且无可注入 seam | entry / space | 无 | 修就绪 |

## 2. 家族与旧分类

| 家族 | 卡 | 数 | P1/P2 | 306–336 已命名的类 | 判定 |
|---|---|---|---|---|---|
| F1 读者复写写者的接受条件 | 337/353/354/355/357 | 5 | 2/3 | 类1「投影/权威状态不一致：306、309、311、313、329、333」 | **同机制复发**；类1只点了区域和一个分支，353/357 把机制说全 |
| F2a 宿主事实 | 338/340/348/349/350 | 5 | **1/4** | 类3「隔离/启动器报告的事实是假的：326、331、332」 | **同机制复发**；349 逐字引用 332 |
| F2b 路由鉴权 | 339 | 1 | 1/0 | 无（336 回顾把它归 C2/routes） | **机制新**；同"宿主拥有的事实"形状 |
| F3 会话扫描读策略 | 345/346/347/356 | 4 | 1/3 | 类2「读取无界/性能随 home 退化：334、335、336」 | **半同**；无界半边复发，容错粒度半边（356）新 |
| F4 一种语言的拼写=全部词表 | 341/342/343/352 | 4 | 2/2 | 类5「门禁/领域硬编码：310、314、315、316、320」；352 另属类7 i18n | **同机制复发**；341 与已修的 320 同 owner、相邻分支 |
| F5 路由边界按段降级 | 351 | 1 | 0/1 | 无 | **新**；但 `consistency.mjs` 是具名绿盲资产，按规则该 promote |
| F6 锁覆盖与放置 | 344/358/359/360 | 4 | 2/2 | 类6「并发/锁：322、330」 | **同区域、机制新**；359 是失败可诊断，严格说是第二小族 |

合计 24 张：P1 9 / P2 15；已归档 6、修就绪 4、调查中 14。没有 P0。

## 3. 本该红的检查：不是"没跑"

20 张的分类（357–360 的 357 未填，其余三张归 entry/space）。346 可归 assertion 或 space，
所以分母写 **12–13/20**：

| 主类 | 卡数 | 卡 |
|---|---|---|
| space | 6–7 | 337、341、342、345、351、356（+346 可归此） |
| entry | 6 | 338、339、340、344、348、349 |
| visibility | 3 | 347、350、352 |
| assertion | 4–3 | 346、353、354、355 |
| type | 1 | 343 |
| execution | **0** | — |

- **12–13/20 是 space/entry**：入口存在，但这一格没铺，或夹具绕过了 seam。
- **0/20 是 execution**：没有一张卡说"测试没跑"；套件在 census 漂移之前是绿的。
- 副类里 assertion 出现 9 次：铺了格子，断言也只覆盖接受路径。
- 结论：这不是执行纪律问题，是**断言空间与夹具空间的设计问题**。

## 4. 绿着但盲：11 + 1

**绿着但盲**指：有一个具名、跑过、对这张 bug 仍然绿的资产。11 张：
337/339/344/345/347/351/352/353/358/359 十张，加 343 的产品门禁（不是测试文件，是
`bsim check --gate scenario` 本身）。另有一张 **354 的资产本身是错的**，不计入"绿"。
最刺眼的三例：

1. **339**：`routes-adversarial.spec.mjs` 的 fake ctx 没有 `connection`，于是每条路由都等于
   "无调用方"；它测的是"路由能跑"，不是"未授权会被拒"。
2. **337/353**：`consistency.mjs` 在 333 的收尾里被当作端到端证据（"8/8 agree"），随后在
   354 的 workspace 上给出 11/12——把 353 和 337 都算成"agree"；直到 354 修完才 12/12。
3. **343**：不是测试绿，是**产品门禁**绿——`bsim check --gate scenario` 把 `1481.47`
   判 PASS。产品自己的 oracle 也会盲。

## 5. 资产缺口：每族最小的一件

| 家族 | 现有资产 | 缺口 | 最小资产（不是全套） | 成本 |
|---|---|---|---|---|
| F1 | `consistency-oracle.spec.mjs` | 只覆盖 projection + probe；`navigation.nextAction` 是第 5 个决定提供者，`phaseSkill` 是终态读者，两者不能混用 `offerable` | 两类读者分开断言；committed fixture workspace + `judge()` `failing === 1` | 半天 |
| F2a | `fresh-start.test.mjs` 的 fake `dsh` | 没有 `kill`/`lsof`/`curl` stub，`gui.sh` 无 `BSIM_GUI_STATE` seam；350 是 probe 不是 gui.sh | 非宿主 pid + 换 workspace 两例，单开 change | 2–3 天 |
| F2b | `routes-adversarial.spec.mjs` | fake ctx 无 `connection` | 用真 `requestRejection` 的 401/201 两例（339 已带） | 已落地 |
| F3 | `tests/lib/evidence/session-log-cost.spec.mjs` | 只证"读头"，无字节计数；`probe-reads.mjs` 是 runtime 未跟踪脚本 | 重写 fs 计数 + 坏 group 只跳过 | 半天 |
| F4 | 英文 fixture + 静态 key 测试 | 无 metamorphic；`1.234,56`/`待定` 无 fixture；动态键静态看不见 | 蜕变对 + `DECISION_TYPES` 枚举 | 半天 |
| F5 | `consistency.mjs`（只读正常 bundle） | 无 escaping symlink 降级 | 一个坏 artifact 的投影 fixture，断言不是 400 | 1–2 小时 |
| F6 | 并发 e2e 的 writer×archive | 锁在 call site 不在 `withCaseMove`；清锁不在 finally；359 无失败文案断言 | `withLockedCaseMove` + `deps` seam + 全退出路径断言 | 随 358/360 fix |

## 6. 可复算

```sh
node probes/analyze/escape-rate.mjs --json        # 总数/车道/barrier/应红覆盖率
node -e "const b=require('./checks/mutants/baseline.json');console.log(b.total,b.killed,b.survivors)"
node -e "const c=require('./checks/quality/coverage-baseline.json');..."  # 按 maxUncovered 排序
git log --since=45.days --format='%ad %s' --date=short | grep ' fix'
```

补充观察（2026-12-03 00:15，HEAD `5a025cf4`）：

- `escape-rate`：351 张卡（333 归档 + 18 活跃），P0/P1 104（29.6%），`shouldRed` 89.7%，
  近 7 天 `shouldRed` 100%（80/80，45 P1）；车道 spec 176 / e2e 83 / checks 42 /
  **entry 0 条永久回归 / wholeClient 0**（entry 车道本身有 1 个 tarball 套件），barrier 前二
  `client-and-host-ui` 80、`gates-and-contracts` 69。
- 变异体：54 个，54 killed，0 survivor；`9d4e47be` 刚重记（`commit 6445eaf9`、
  digest `bf4012df`）。但 `projection.mjs`、`ledger.mjs`、`cases.mjs`、`trace.mjs`、
  `navigation.mjs`、`gui.sh` 均为 **0 个**。11-29 的 AC2 写的是"`projection.mjs` **或**
  `studio.mjs`"，落地选了 studio（M52）；盲区没有关闭，只是换了位置。`test:mutants` 仍要求
  干净树，修复轮 dirty 时会 exit 2——资产在，但不在流程里。
- 覆盖率基线：96 个文件允许 561 条未覆盖分支；前六名 `trajectory-diagnose` 42、
  `routes` 40、`default-workspace` 22、`cases` 18、`case-ops` 18、`pev` 18。波次 owner 中
  trajectory/routes/trace-log/trace/projection 都在前 15；但 case 生命周期组
  （`case-archive` 3 张 + `state` 1 张）只有 5 条允许未覆盖，也出了 4 张卡——分支覆盖预测不了
  锁放置，机制决定资产类型。
- 波次节奏：11-18 40 张、11-23 33、11-24 33、11-27 29、11-22 24、12-02 24；12-02 不是异常，
  是三周内第 7 个 ≥20 张的波次。开卡数受探索投入影响，不能直接当缺陷密度；它也不能证明
  "资产没有复利"，只能说这个量还没测过。
- 下一波：361–367（7 张，全 P2，release/upgrade/migrate/manual），0/7 落在 F1–F6。家族 loop
  防复发，不防新家族；这是它的边界，不是它的失败。
