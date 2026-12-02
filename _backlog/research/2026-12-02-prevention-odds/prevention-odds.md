---
topic: prevention-odds
intent: 在 PROB、测试资产、劳动纪律三条线上给出最小前置投入、上限与可证伪点，并解释四轮预防研究为何没有阻止 2026-12-02 这一波
---

# 预防的赔率：三条线、三笔赌注、一个上限

## 1. 结论

该赌，但赌点不是"更多测试"，是**把预防仪器的单位从"防线/文件/卡"换成"缺陷家族"**。三笔：

1. **PROB**：判定权归写者，探针只做薄 CLI；oracle 进 spec lane，并配一个
   committed 的 known-bad fixture。一个家族一个 oracle，不是一个 bug 一条回归。
2. **测试资产**：按机制选资产类型——不变量/差分（F1/F2/F4）、输入空间（F3/F5）、
   交错/故障注入（F6）——而不是按文件加 mutant。生成器已经在手，搬运优先于重写。
3. **劳动纪律**：把**便宜且静态**的检查移到不能跳过的边界（`census` 进 `verify:fast`），
   把证据独立性写成评审规则（fix 里出生的探针不能当这个 fix 的证据；AC 里的 "or" 是逃生门）。

**上限**：1–2 个 agent-day，不新增常驻 gate，不新增账本。原因是这一波 P1 9 / P2 15、没有 P0；
该修的是"下一波不再以同样方式发生"，不是建一个测试部。

## 2. 这一波的实际形状

24 张卡（337–360），7 个家族（F2 拆 launcher/route 两面）。详见
[波次证据](2026-12-02-wave-evidence.md)。

- **5/7 族在 306–336 的回顾里已经被命名**：F1（类1 投影/权威）、F2a（类3 启动器报告假事实）、
  F3（类2 读取无界，半族）、F4（类5 领域硬编码）、F6（类6 并发/锁，区域）。只有 F2b 路由鉴权
  与 F5 按段降级是机制上新出现的。
- **12/20 的"本该红的检查"是 space/entry，0/20 是 execution**：入口在，格子没铺；或者夹具
  绕过了 seam。没有一张卡说"测试没跑"。
- **至少 11/24 有一个跑过、还是绿的资产**：337/339/344/345/347/351/352/353 各有具名绿资产，
  343 是产品门禁绿，354 的资产本身是错的，358/359 是"只断言成功"的并发用例。
- **12-02 不是异常**：11-18 40 张、11-23 33、11-24 33、11-27 29、11-22 24、12-02 24；三周内
  第 7 个 ≥20 张的波次。开卡数受探索投入影响，不能直接当缺陷密度，但足以说明每波之后没有
  留下会复利的资产。
- **仪式是满分的**：近 7 天 `shouldRed` 100%（80/80）、`永久回归` 100%，同期 80 张卡、45 张 P1
  （`node probes/analyze/escape-rate.mjs --days 7`）。记录合规和逃逸上升可以同时成立；缺的不是
  字段，是字段指向的单位。

## 3. 为什么现有仪器没挡住：单位错配

这些仪器都不是错的；它们回答的是**邻近**的问题，不是"这条规则被几个读者复写，谁该拥有
让它红的 oracle"。

| 仪器 | 现在的单位 | 能回答 | 答不了 | 12-02 的后果 |
|---|---|---|---|---|
| `escape-rate` | barrier（7 个关键词桶） | 哪条防线被穿透 | 哪条规则被复写、谁该拥有 oracle | F1 的 4 张分散在 client/gates/cli 桶；同一规则被拆开统计 |
| 变异体 | 文件/子系统 | 这个文件的断言能不能杀一个变异 | 机制是否被覆盖；"or" 让盲区搬家 | `projection.mjs`/`ledger.mjs` 0 mutant；M52 落在 studio |
| 覆盖率基线 | 每文件允许未覆盖行数 | 这个文件还有多少没走 | 哪条分支对应哪类输入 | `trajectory-diagnose` 42、`routes` 40 仍出卡；`case-archive` 只有 5 条也出 4 张 |
| `先红检查` | 每卡一段叙述 | 这一张该红没红 | 同族下一张会不会再漏 | 20 张都答了，F1 仍然在 357 复发 |
| 单拥有者 | 写者/模块 | 这份事实只有一份写 | 读者有没有复写 | `appendDecision` 是单拥有者，3 个读者各抄一份 |
| 测试车道 | 成本/入口 | 这条证据多贵 | 这个家族有没有资产 | entry 车道只有 1 个套件、0 条永久回归；launcher 5 张卡无负例 |

所以"再跑一遍全量"、"再加一层 gate"都不对症：全量是绿的（在 census 漂移之前），这些缺陷
对它是构造性不可见的。

最典型的一处：11-21 的 single-owner 任务写的是"derive `pendingHitl` from the ledger"，但落地
只共享了 `DECISION_PHASES`/`DECISION_OPTIONS` 两张表，没有共享 `decisionRejection` 这个真正
决定"能不能记"的谓词。表可以共享，谓词仍然各写一份；337/353 就长在这个缝里。BUG-353 自己
写得很清楚："投影侧 `projection.mjs::pendingHitl` 不调用其中任何一道"。

## 4. 三笔赌注

### A. PROB：oracle 归位，探针只做薄 CLI

**赌什么**：每条"读者可提供什么"的规则，只能从写者的接受谓词导出；oracle 进 spec lane，
探针只负责采样。一个家族一个 oracle。

**证据**：`decisionRejection` 把 4 份复写收成 1 份（337/353/355 + 354），4 张卡 1 个 change；
但 357 证明还有第 5 个读者（`navigation.mjs::nextAction` + `phaseSkill`），直到修复评审才被
发现。**修已知读者不等于关家族；需要一次读者普查**。

**最小资产**：
- 把 `consistency.mjs` 的判定导成 `judge()`，配一个 committed fixture workspace
  （superseded + legacy + closed），spec 断言 `failing === 1`；探针仍是 on-demand。
- 一张表驱动 spec：列出所有"可提供决策"的读者，逐个断言 `offerable === (writer 接受)`；
  先覆盖 `projection`、`pendingBlockRequest`、`navigation`，其余按 grep 补。
- 读者普查的判据：grep `state.phase` / `state.status` / `DECISION_TYPES` 的决策点，每个都
  必须 import 写者的谓词。

**成本**：一个 spec + 一个 fixture + 3 个调用点，约半天。
**不赌**：把 `consistency` 塞进 CI 当 gate（doctrine：探针不拦变更；一拦就有人为绿削弱它）；
让 oracle 调投影自己的 helper（它必须调写者，不能调读者）。

### B. 测试资产：按机制选类型，不按文件加 mutant

**赌什么**：资产类型跟着失败机制走。加 mutant 是必要的，但不是充分的；`case-archive` 只有
5 条允许未覆盖、仍出 4 张卡，说明分支覆盖和文件级 mutant 都看不见"锁放在哪"。

| 机制 | 资产类型 | 家族 | 最小一件 |
|---|---|---|---|
| 读者与写者的接受条件漂移 | 不变量/差分 | F1/F2a/F4 | 表驱动 spec：同一语义、不同写法，结论必须一致 |
| 输入空间里的坏格 | 生成器 + 自证 fixture | F3/F5 | N=10 vs N=100 的读取字节数断言；escaping symlink 只坏自己那段 |
| 交错与失败路径 | 交错/故障注入 | F6 | `withCaseMove` 骨架持锁 + `deps` seam + "所有退出路径归档副本无锁"断言 |

**证据**：F2 的假 `dsh` HTTP host seam 已经在 `fresh-start.test.mjs` 里，缺的只是 4 个负例
（非宿主 pid、换 workspace、双 launcher、`--verify` 验的是不是请求的那个）；F4 的
`gates.spec.mjs:72` 已有中文"分歧"分支，缺"全票"；F3 的 `session-log-cost.spec` 证明"读头"，
但没有字节计数。**最小资产大多是在现有 seam 上加一格，不是新框架。**

**成本**：F1 fixture + F2 四例 + F3 计数 + F4 一对 + F5 一例 + F6 一 mutant，约 1 个 agent-day。
**不赌**：新生成器框架、新 CI job、为了凑数按文件加 mutant；重的生成器留在 `runtime/explore/`
当探针，轻的"空间"抽成表/夹具工厂进 spec。

### C. 纪律：把便宜的检查移到边界，把证据独立写成规则

**赌什么**：少写"请注意"，多把已存在的静态检查放到提交/落地边界；证据的独立性由评审规则
保证，不由字段自证。

**证据（三条，都是这轮实测）**：
1. **census 漂移**：BUG-344 的修复提交 `45ca4bf3` 留下 2 条（`concurrency.e2e.mjs` 4→5、
   `case-archive.spec.mjs` 16→17）；339 的修复又留下 1 条（`routes-adversarial.spec.mjs` 7→8）。
   截至收笔（HEAD `9d4e47be`）`censusErrors()` 仍是 1 条。`pnpm test` 在 `--all` 下会直接失败，
   但 `verify:fast` 不查 census；BUG-344 的 Delivery Record 只跑了 targeted tests +
   `verify:fast`，却写 `未执行的检查: none`。**字段是诚实的，但"未跑全量"没有代价。**
2. **fix 里出生的探针自证**：BUG-333 的收尾把刚新增的 `consistency.mjs` 当端到端证据
   （"8/8 agree"）；它在 354 的 workspace 上给 11/12，把 353 和 337 都算成 agree。
3. **AC 里的 "or" 是逃生门**：11-29 的 AC2 写"`projection.mjs` **或** `studio.mjs`"，
   落地选了 M52（studio），`projection.mjs` 至今 0 mutant；盲区没有关闭，只是换了位置。
4. **检查器会继承委托它的那个 bug**：`tests/lib/gates/adversarial-matrix.spec.mjs` 只断言
   "2xx–5xx 且不泄密"，所以 BUG-351 的 400 按构造就能通过；`consistency.mjs` 在 333 的收尾里
   8/8 也是同一形状。检查器是按"让这次修复变绿"写的，不是按"让下一个兄弟变红"写的。

**最小规则**：
- 把 `censusErrors()` 放进 `verify:fast`（纯静态、不用跑测试）；这是现有检查换边界，不是新 gate。
- 被引用为证据的探针必须有 committed known-bad fixture；fix 里出生的探针不能是该 fix 的唯一
  端到端证据。
- AC 里的 "X or Y" 必须写成 "X and Y" 或 "X，Y 仅在 Z 时"；不能让盲区在 or 之间搬家。
- `未执行的检查` 必须点名"要求的全量/套件没跑"，否则 closeout 视为未完成。

**成本**：一条 verify 门 + 三条评审规则，接近零。
**不赌**：新账本、新 gate、再加一段"请注意"；11-13 已经证明提醒会被读过就忘。

## 5. 决定规则

- **何时 promote**：家族在本波 ≥2 张卡，或已有一个"绿着但盲"的具名资产。否则只做 per-card
  回归，不建家族资产。
- **资产门槛**：指明 owner 谓词；在 spec/checks 车道；有 known-bad fixture 或 mutant；单次
  <2s；否则留在 `probes/` 并写明 on-demand 的消费者。
- **上限**：1–2 个 agent-day；7 个家族里这轮只做 4–5 件（F1/F2a/F3/F4/F6），F2b/F5 随各自
  的 bug fix 落地。
- **优先级**：F1 读者普查（复发最高）→ F2a 四例（最便宜、seam 已在）→ F3 读取计数 →
  F4 蜕变对 → F6 锁 mutant。F5 等 351 的修复。
- **反模式**：为每个 bug 建一个家族资产；为覆盖率加 gate；把探针升成 gate；用"or"写 AC。

## 6. 可证伪点

- 下一波新卡的 `本该红的检查` 里 space/entry 占比 **<25%**（这波 60%），绿着但盲 **≤2**
  （这波 ≥11），execution 仍为 0。
- 同族 60 天内不再出新卡（class graduation 的验收）；若下一波主要是**新**家族，说明家族
  loop 过拟合，应该缩回 per-card。
- `census` 进 `verify:fast` 后，单次增量 **<1s**；否则退回 pre-push。
- F2 harness 若需要 >3 个 stub 才能确定性，保留 `runtime/explore/c4` 的 repro，不强行入库。

## 7. 修复轮自己给的证据（357–360）

研究期间，卡群从 20 长到 24：357 是 F1 的**第 5 个读者**（navigation），358–360 是 344 的
**同族兄弟**（restore/purge 不入锁、失败文案、清锁不在 finally）。这是本轮最强的证据：

- 344 的修复没有关闭 F6，只关闭了 archive 这一条路径；review 马上找出 3 个兄弟。
- 337/353 的修复没有关闭 F1，只关闭了 projection/probe；review 马上找出 navigation。
- 357 的 `本该红的检查` 是空的（P2 允许）——家族里最新的一张卡没有回答"哪条检查该红"，
  而答案正是"读者普查"。P2 豁免在这里刚好放过了最该被问的那一格。

另外两处"盲区是配置出来的"：`tools/dev/*.sh` 不在 `document-only.mjs` 的 `PROD_SCAN_DIRS`，
也不在任何测试车道；`session-log.mjs` 对 `no-raw-case-fs` 豁免。launcher 的 5 张卡和 F3 的
4 张卡正好落在这两个豁免里——不是没人想测，是它们不在任何仪器的扫描面里。

这不是说修复轮做得差；review 能找出来是好事。问题是它们**在 review 才被找出来**，而不是在
下一波之前由一个家族资产找出来。

## 8. 未决问题

1. **先做哪一族**：建议 F1 读者普查 + F2a 四例；若只允许一件，选 F1（复发最高、资产最薄）。
2. **`family` 放哪**：bug 卡 frontmatter 加 `family: <rule-slug>`，还是只在 `## 修复编组` 里
   写一行？前者可被 `escape-rate` 聚合，后者零 schema 变动。建议前者，但先用手工表验证一版。
3. **census 进 `verify:fast` 还是 pre-push**：前者能挡住已提交的漂移，后者只挡住推送；
   建议前者，测一次增量再定。
4. **变异体基线的可复跑性**：`9d4e47be` 刚把基线重记到 54/54（`commit 6445eaf9`、
   digest `bf4012df`），fresh 不是问题；问题是 `test:mutants` 仍要求干净树，修复轮 dirty 时
   直接 exit 2。要不要在本轮把"干净树"这条也做成可诊断（报告"因 dirty 跳过"而不是静默
   exit 2），还是保持现状？
5. **是否需要一次独立评审**：本研究的结论会决定下一轮投入，建议至少一次 `reviewer: subagent`
   的红队复核，重点打"家族边界"和"成本估计"。
6. **339 已落修、change 待归档**：[cockpit-route-authorization](../../../openspec/changes/cockpit-route-authorization/proposal.md)
   已把写路由接到宿主 `requestRejection`；本卡不重复鉴权修复，只把它的负例当作 F2b 的资产。
