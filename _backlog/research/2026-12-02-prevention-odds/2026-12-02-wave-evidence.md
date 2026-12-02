---
topic: prevention-odds
intent: 把 2026-12-02 探索波次的缺陷按"家族 / 复写的事实 / 本该红的检查 / 已有资产"逐卡定格，作为三笔前置投入的定量底座
---

# 12-02 波次证据：24 张卡、7 个家族、11 张绿着但盲的资产

## 0. 口径

- **卡群**：`BUG-337..356` 是探索会话当天开出的 20 张；研究期间修复轮又开出
  `BUG-357..360`，机制仍是同一批，所以本文按 **24 张**统计，但 357–360 单列，避免把
  "修复轮新发现"混进"探索命中率"。
- **状态**：截至 2026-12-02 晚，337/344/353/354/355 已归档（5 张）；339/357/358/359/360
  为 `修就绪`；其余 14 张 `调查中`。
- **家族**：按"同一条规则/不变量被复写在哪些 owner"归并，不按目录或章程归并。F2 拆两面：
  F2a = launcher 报告宿主事实，F2b = 路由鉴权；两者最小资产不同。
- **本该红的检查**：用 `openspec/methods/bug-fix.md` Step 3 的六分类
  （space / execution / type / entry / assertion / visibility）；一卡两面的取主类，副类在
  第 3 节说明。
- **证据来源**：逐卡读 `## 症状` / `## 根因` / `## 本该红的检查`；`_backlog/issues/2026-12-02-exploratory-bug-hunt-charters.md`
  的 306–336 根因分类；`probes/analyze/escape-rate.mjs --json`；`checks/mutants/baseline.json`；
  `checks/quality/coverage-baseline.json`。分类是判断，不是脚本输出；可复算项在 §6 给出命令。

## 1. 逐卡

| 卡 | 级 | 家族 | 被复写的事实（owner） | 本该红的检查（主/副） | 已有资产 | 状态 |
|---|---|---|---|---|---|---|
| 337 | P1 | F1 | 终态"不接受决策"集合；`projection.mjs::pendingHitl` 只复刻 `ledger.mjs::appendDecision` 三道门中的一道 | space / entry | 绿·盲 `probes/e2e/consistency.mjs` | 已修 |
| 338 | P2 | F2a | "这个 pid 是宿主"；`gui.sh::healthy()` 只信 `kill -0`+curl，不问端口归属 | entry / visibility | 无 | 调查中 |
| 339 | P1 | F2b | "这个调用方已授权"；`routes.mjs::registerCockpitRoutes` 不调用宿主 `requestRejection` | entry / space | 绿·盲 `tests/lib/cockpit/routes-adversarial.spec.mjs`（fake ctx 无 `connection`，每条路由都等于"无调用方"） | 修就绪 |
| 340 | P2 | F2a | "一个 dev home 只有一个宿主"；`gui.sh start` 覆盖单槽 `runtime/gui.state`，旧 pid 不报告 | entry / visibility | 无 | 调查中 |
| 341 | P1 | F4 | "所有席位同意"；`gates/panel.mjs::checkChairConsistency` 要英文 verdict token | space / assertion | 无（fixture 只有英文；合法中文反而判红） | 调查中 |
| 342 | P2 | F4 | 什么算"未填"；`gates/{frame,final}.mjs` 占位符词典只有英文 | space / assertion | 无 | 调查中 |
| 343 | P1 | F4 | 一个数字的含义；`lib/calc.mjs` 归一化假设 en `,`=千分位 `.`=小数点 | type / assertion | 绿·盲 `bsim check --gate scenario`（`1481.47` 被判 PASS） | 调查中 |
| 344 | P1 | F6 | 哪些操作持 case 锁；`case-archive.mjs` 采样 `.bsim.lock`，不调 `state.mjs::withLock` | entry / assertion | 绿·盲 `tests/cli/concurrency.e2e.mjs`（只测 writer×archive 成功） | 已修 |
| 345 | P1 | F3 | 哪些 session 是候选；`childSessionCandidates` 的桶回退 vs `subagent/catalog` 作用域 | space / assertion | 绿·盲（335 的"有界"断言只覆盖 catalog 路径） | 调查中 |
| 346 | P2 | F3 | "这个 session 属于本 workspace"；`findWorkspaceSessions` 先整份解压再按 cwd 丢弃 | assertion / space | 无（`forEachSessionHeadEvent` 已存在未用） | 调查中 |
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
| 357 | P2 | F1 | 下一步该记什么；`navigation.mjs::nextAction` 与 `phaseSkill` 用 if 链重推，不问 `decisionRejection` | 未填（P2 允许） | 无 | 修就绪 |
| 358 | P1 | F6 | 哪些操作持 case 锁；`restoreCase`/`purgeCase` 与 `archiveCase` 共用 `withCaseMove`，锁只加在后者调用点 | entry / space | 绿·盲 `tests/cli/concurrency.e2e.mjs`（writer×archive 有，writer×restore/purge 无） | 修就绪 |
| 359 | P2 | F6 | 失败方的可读性；`withLock`/`readState` 把"路径中途消失"报成裸 `ENOENT` | space / type | 绿·盲（用例只断言归档成功，不验失败文案） | 修就绪 |
| 360 | P2 | F6 | 归档后清锁的异常安全；`archiveCase` 的删除不在 `finally`，且无可注入 seam | entry / space | 无 | 修就绪 |

## 2. 家族与旧分类

| 家族 | 卡 | 数 | P1/P2 | 306–336 已命名的类 | 判定 |
|---|---|---|---|---|---|
| F1 读者复写写者的接受条件 | 337/353/354/355/357 | 5 | 2/3 | 类1「投影/权威状态不一致：306、309、311、313、329、333」 | **复发**；类1只点了区域和一个分支，353/357 把机制说全（reader 给 H2、writer 拒 H2） |
| F2a 宿主事实 | 338/340/348/349/350 | 5 | 2/3 | 类3「隔离/启动器报告的事实是假的：326、331、332」 | **复发**；349 逐字引用 332 |
| F2b 路由鉴权 | 339 | 1 | 1/0 | 无（336 回顾把它归 C2/routes） | **机制新**；同"宿主拥有的事实"形状 |
| F3 会话扫描读策略 | 345/346/347/356 | 4 | 1/3 | 类2「读取无界/性能随 home 退化：334、335、336」 | **半复发**；无界半边复发（345=335 再深一层），容错粒度半边（356）新 |
| F4 一种语言的拼写=全部词表 | 341/342/343/352 | 4 | 2/2 | 类5「门禁/领域硬编码：310、314、315、316、320」；352 另属类7 i18n | **复发**；341 与已修的 320 同 owner、相邻分支（320 修分歧，341 是全票） |
| F5 路由边界按段降级 | 351 | 1 | 0/1 | 无 | **新**；"一个坏 artifact 不能拖垮整份投影"没有成文检查 |
| F6 锁覆盖与放置 | 344/358/359/360 | 4 | 2/2 | 类6「并发/锁：322、330」 | **区域复发、机制新**；322/330 是等待预算，344 是"哪些操作入锁"，358 是"共用骨架"，359/360 是失败路径 |

合计 24 张：P1 9 / P2 15；已归档 5、修就绪 5、调查中 14。没有 P0。

## 3. 本该红的检查：不是"没跑"

20 张的严格分类（357–360 的 357 未填，其余三张归 entry/space）：

| 主类 | 卡数 | 卡 |
|---|---|---|
| space | 6 | 337、341、342、345、351、356 |
| entry | 6 | 338、339、340、344、348、349 |
| visibility | 3 | 347、350、352 |
| assertion | 4 | 346、353、354、355 |
| type | 1 | 343 |
| execution | **0** | — |

- **12/20 是 space/entry**：入口存在，但这一格没铺，或夹具绕过了 seam。
- **0/20 是 execution**：没有一张卡说"测试没跑"；套件一直是绿的。
- 副类里 assertion 出现 9 次：铺了格子，断言也只覆盖接受路径。
- 结论：这不是执行纪律问题，是**断言空间与夹具空间的设计问题**。

## 4. 绿着但盲：9 + 1

20 张里，9 张有一个**具名、跑过、还是绿**的资产：337、339、344、345、347、351、352、353，
以及 343 的产品门禁；354 的资产本身是错的。最刺眼的三例：

1. **339**：`routes-adversarial.spec.mjs` 的 fake ctx 没有 `connection`，于是每条路由都等于
   "无调用方"；它测的是"路由能跑"，不是"未授权会被拒"。
2. **337/353**：`consistency.mjs` 在 333 的收尾里被当作端到端证据（"8/8 agree"），随后在
   354 的 workspace 上给出 11/12——把 353 和 337 都算成"agree"；直到 354 修完才 12/12。
3. **343**：不是测试绿，是**产品门禁**绿——`bsim check --gate scenario` 把 `1481.47`
   判 PASS。产品自己的 oracle 也会盲。

24 张里再加 358/359（并发用例只断言成功、不验失败文案），绿着但盲至少 11 张。

## 5. 资产缺口：每族最小的一件

| 家族 | 现有资产 | 缺口 | 最小资产（不是全套） |
|---|---|---|---|
| F1 | `consistency-oracle.spec.mjs`（刚有） | 只覆盖 projection + probe；`navigation.mjs::nextAction`/`phaseSkill` 仍是第 5 个读者 | 读者普查：grep 所有 `state.phase`/`status` 决策点，逐个改 import `decisionRejection`，一个表驱动 spec 钉住"offerable = writer 接受" |
| F2a | 无状态生命周期测试 | `gui.sh` 550 行 bash，只有 flag/permission/order 测试 | 假二进制 harness：stub `lsof`/`kill`/`curl` + 临时 `BSIM_GUI_STATE`，跑 5 个序列（pid 复用、双 launcher、换 workspace、run set、URL 归属） |
| F2b | `routes-adversarial.spec.mjs` | fake ctx 无 `connection`，auth seam 被夹具删掉 | 一个用真 `requestRejection` 的 route 测试：无 token → 401；有 token → 200 |
| F3 | 335 的 bounded 断言 | 只覆盖 catalog 路径；`probe-reads.mjs` 的 fs 计数没进 spec | 读预算断言：N=10 vs N=100，断言 `readSync` 字节数不随 N 增长；坏 group 只跳过不致命 |
| F4 | 英文 fixture + 静态 key 测试 | 无语言/数值格式 metamorphic；动态键 `'hitl.'+type` 静态看不见 | 蜕变矩阵：只换语言/币种/数值书写/tier 数，门禁结论不得翻转；从 `DECISION_TYPES` 枚举词典键 |
| F5 | 无 | 降级矩阵缺 escaping symlink | 一个投影 fixture：一个 artifact 不可读，其余段仍返回；断言不是 400 |
| F6 | 并发 e2e 的 writer×archive | restore/purge 不入锁；清锁不在 finally；无故障注入 seam | 把 `withLock` 放进 `withCaseMove` 骨架；加 `deps` seam；断言"所有退出路径归档副本无锁" |

## 6. 可复算

```sh
node probes/analyze/escape-rate.mjs --json        # 总数/车道/barrier/应红覆盖率
node -e "const b=require('./checks/mutants/baseline.json');console.log(b.total,b.killed,b.survivors)"
node -e "const c=require('./checks/quality/coverage-baseline.json');..."  # 按 maxUncovered 排序
git log --since=45.days --format='%ad %s' --date=short | grep ' fix'
```

补充观察（2026-12-02 实测）：

- `escape-rate`：351 张卡（332 归档 + 19 活跃），P0/P1 104（29.7%），`shouldRed` 89.7%，
  近 7 天 `shouldRed` 100%（80/80，45 P1）；车道 spec 176 / e2e 83 / checks 42 /
  **entry 0 条永久回归 / wholeClient 0**（entry 车道本身有 1 个 tarball 套件），barrier 前二
  `client-and-host-ui` 80、`gates-and-contracts` 69。
- 变异体：54 个，54 killed，0 survivor；但 `projection.mjs`、`ledger.mjs`、`cases.mjs`、
  `trace.mjs`、`navigation.mjs`、`gui.sh` 均为 **0 个**。11-29 的 AC2 写的是
  "`projection.mjs` **或** `studio.mjs`"，落地选了 studio（M52）；盲区没有关闭，只是换了位置。
  基线记录停在 `ecadbef9` / `packDigest 9e12a9d4`，当前树 dirty、digest 不同，
  `test:mutants` 会 exit 2——54/54 目前不是可复跑状态。
- 覆盖率基线：96 个文件允许 561 条未覆盖分支；前六名 `trajectory-diagnose` 42、
  `routes` 40、`default-workspace` 22、`cases` 18、`case-ops` 18、`pev` 18。波次 owner 中
  trajectory/routes/trace-log/trace/projection 都在前 15；但 `case-archive` 只有 5 条也出了
  4 张卡——分支覆盖预测不了锁放置，机制决定资产类型。
- 波次节奏：11-18 40 张、11-23 33、11-24 33、11-27 29、11-22 24、12-02 24；12-02 不是异常，
  是三周内第 7 个 ≥20 张的波次。开卡数受探索投入影响，不能直接当缺陷密度，但足以说明
  "每波之后没有留下会复利的资产"。
