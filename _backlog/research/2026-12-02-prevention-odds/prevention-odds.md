---
topic: prevention-odds
intent: 在 PROB、测试资产、劳动纪律三条线上给出最小前置投入、上限与可证伪点，并解释四轮五份预防研究为何没有阻止 2026-12-02 这一波
---

# 预防的赔率：三条线、三笔赌注、一个上限

## 1. 结论

该赌，但赌点不是"更多测试"，是**把预防仪器的单位从"防线/文件/卡"换成"缺陷家族"**。三笔：

1. **PROB**：判定权归写者，探针只做薄 CLI；oracle 进 spec lane，并配一个 committed 的
   known-bad fixture。一个家族一个 oracle，不是一个 bug 一条回归。
2. **测试资产**：按机制选资产类型——不变量/差分（F1/F2/F4）、输入空间（F3/F5）、
   交错/故障注入（F6）——而不是按文件加 mutant。**F2a 不是"seam 已在"**：它需要新的
   kill/lsof/curl stub，成本最高，不放进第一轮 pilot。
3. **劳动纪律**：把**便宜且静态**的检查移到不能跳过的边界（`census` 进 `verify:fast`），
   把证据独立性写成评审规则（fix 里出生的探针不能当这个 fix 的证据；AC 里的 "or" 是逃生门）。

**上限**：2–3 个 agent-day。不新增 gate 文件，但要说清楚：**新增一个 frontmatter 字段
（`family`）、一个 `escape-rate` 视图、把现有 census 检查换到提交边界**——这三件不是零成本，
只是没有第二套状态源。

## 2. 这一波的实际形状

24 张卡（337–360），7 个家族（F2 拆 launcher/route 两面）。详见
[波次证据](2026-12-02-wave-evidence.md)。

- **复发有，但别夸大**：F1/F2a/F4 与 306–336 的分类**同机制**；F3 是**半同**（无界半边）；
  F6 是**同区域、机制新**。只有 F2b（路由鉴权）与 F5（按段降级）是全新的。**选择偏差**：
  charter 卡自己说"章程就是照着这几类设计的"，所以"命中同类"不奇怪；真正不受选择影响的
  是 357–360——修复轮自己长出来的兄弟。
- **12–13/20 的"本该红的检查"是 space/entry，0/20 是 execution**：入口在，格子没铺；或者
  夹具绕过了 seam。没有一张卡说"测试没跑"。
- **绿着但盲**：9 张有一个具名、跑过、仍然绿的资产（337/339/344/345/347/351/352/353 +
  343 的产品门禁）；354 的资产本身是错的；再加 358/359 两张"只断言成功"的并发用例。
  合计 **11 张绿着但盲 + 1 张资产错**。
- **波次仍在发生**：11-18 40 张、11-23 33、11-24 33、11-27 29、11-22 24、12-02 24，三周内
  第 7 个 ≥20 张的波次。开卡数受探索投入影响，不能当缺陷密度；**它也不能证明"资产没有复利"**，
  只能说"我们没测过复利"。这个量要下一波的指标来回答。
- **下一波已经来了**：361–367（7 张，全 P2，release/upgrade/migrate/manual）**0/7 落在
  F1–F6**。这命中 §6 证伪点的一半：家族 loop 防复发，不防新家族。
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
| 覆盖率基线 | 每文件允许未覆盖行数 | 这个文件还有多少没走 | 哪条分支对应哪类输入 | `trajectory-diagnose` 42、`routes` 40 仍出卡；case 生命周期组只有 5 条也出 4 张 |
| `先红检查` | 每卡一段叙述 | 这一张该红没红 | 同族下一张会不会再漏 | 20 张都答了，F1 仍然在 357 复发 |
| 单拥有者 | 写者/模块 | 这份事实只有一份写 | 读者有没有复写 | `appendDecision` 是单拥有者，3 个读者各抄一份 |
| 测试车道 | 成本/入口 | 这条证据多贵 | 这个家族有没有资产 | entry 车道只有 1 个套件、0 条永久回归；launcher 5 张卡无负例 |

所以"再跑一遍全量"、"再加一层 gate"都不对症：全量在 census 漂移前是绿的，这些缺陷对它是
构造性不可见的。

最典型的一处：11-21 的 single-owner 任务写的是"derive `pendingHitl` from the ledger"，但落地
只共享了 `DECISION_PHASES`/`DECISION_OPTIONS` 两张表，没有共享 `decisionRejection` 这个真正
决定"能不能记"的谓词。表可以共享，谓词仍然各写一份；337/353 就长在这个缝里。BUG-353 自己
写得很清楚："投影侧 `projection.mjs::pendingHitl` 不调用其中任何一道"。

## 4. 三笔赌注

### A. PROB：oracle 归位，探针只做薄 CLI

**赌什么**：每条"读者可提供什么/该建议什么"的规则，只能从写者的接受谓词导出；oracle 进
spec lane，探针只负责采样。一个家族一个 oracle。

**证据**：`decisionRejection` 把 4 份复写收成 1 份（337/353/355 + 354），4 张卡 1 个 change；
但 357 证明还有第 5 个读者（`navigation.mjs::nextAction`），直到修复评审才发现。**修已知读者
不等于关家族；需要一次读者普查，而且要把两类读者分开**。

**最小资产**：
- **决定提供者**（`projection.pendingHitl`、`navigation.nextAction`）：断言
  `offerable === {o | decisionRejection(...) === null}`。
- **终态/请求读者**（`ledger.pendingBlockRequest`、`navigation.phaseSkill`，后者在 `src/lib/`）：
  它们不"提供决策"，所以不能套 `offerable`；断言 `status ∈ {blocked,superseded}` 时不产生
  "可记决策"的请求/建议。
- 把 `consistency.mjs` 的判定导成 `judge()`，配一个 committed fixture workspace
  （superseded + legacy + closed），spec 断言 `failing === 1`；探针仍是 on-demand。

**成本**：一个 spec + 一个 fixture + 3 个调用点，约半天。
**不赌**：把 `consistency` 塞进 CI 当 gate（doctrine：探针不拦变更；一拦就有人为绿削弱它）；
让 oracle 调投影自己的 helper（它必须调写者，不能调读者）。

### B. 测试资产：按机制选类型，不按文件加 mutant

**赌什么**：资产类型跟着失败机制走。加 mutant 是必要的，但不是充分的；case 生命周期组只有
5 条允许未覆盖、仍出 4 张卡（344/358/359/360），说明分支覆盖和文件级 mutant 都看不见
"锁放在哪 / 失败怎么说"。

| 机制 | 资产类型 | 家族 | 最小一件 |
|---|---|---|---|
| 读者与写者的接受条件漂移 | 不变量/差分 | F1/F2a/F4 | 表驱动 spec：同一语义、不同写法，结论必须一致 |
| 输入空间里的坏格 | 生成器 + 自证 fixture | F3/F5 | N=10 vs N=100 的读取字节数断言；escaping symlink 只坏自己那段 |
| 交错与失败路径 | 交错/故障注入 | F6 | `withCaseMove` 骨架持锁 + `deps` seam + "所有退出路径归档副本无锁"断言 |

**逐族的真实缺口**：
- **F1**：见 §4A；`phaseSkill` 不是决定提供者，不能混进 `offerable` 断言。
- **F2a**：最大的一族（5 张），但**最贵**。`fresh-start.test.mjs::freshRoot()` 只假 `dsh`
  二进制，没有 `kill -0`/`lsof`/`curl` stub，`gui.sh` 也没有 `BSIM_GUI_STATE` 测试 seam；
  最小 2 例（非宿主 pid、换 workspace）需要新 stub，单开 change，2–3 天。
- **F3**：`tests/lib/evidence/session-log-cost.spec.mjs` 证明"读头"，但没有字节计数；
  `runtime/explore/c3/repro/probe-reads.mjs` 是**未跟踪**的探索脚本，要重写，不是搬运。
- **F4**：`gates.spec.mjs:72` 已有中文"分歧"分支，缺"全票"；`1.234,56` 与 `待定` 从未进
  fixture；`DECISION_TYPES` 的动态键从未被枚举——metamorphic 对 + 枚举两件都要做。
- **F5**：只有 1 张卡，但 `consistency.mjs` 只读正常 bundle，是**具名绿着但盲**的资产，
  按 §5 的规则应当 promote；最小一件是 escaping-symlink 的降级 fixture，很便宜。
- **F6**：锁放置（344/358/360）与失败可诊断（359）是两条规则；按 bug-fix Step 4 应拆，
  最小修法是把锁放进 `withLockedCaseMove` 骨架，不是给每个 call site 加锁。

**成本**：F1 + F3 + F4 + F5 的 pilot 约 1–1.5 个 agent-day；F2a/F6 另算。
**不赌**：新生成器框架、新 CI job、为了凑数按文件加 mutant；重的生成器留在 `runtime/explore/`
当探针，轻的"空间"抽成表/夹具工厂进 spec。

### C. 纪律：把便宜的检查移到边界，把证据独立写成规则

**赌什么**：少写"请注意"，多把已存在的静态检查放到提交/落地边界；证据的独立性由评审规则
保证，不由字段自证。

**证据（四条，都是这轮实测）**：
1. **census 漂移**：BUG-344 的修复提交 `45ca4bf3` 留下 2 条（`concurrency.e2e.mjs` 4→5、
   `case-archive.spec.mjs` 16→17）；339 的修复又留下 1 条（`routes-adversarial.spec.mjs` 7→8）。
   截至收笔（HEAD `5a025cf4`）`censusErrors()` 仍是 1 条。`pnpm test` 在 `--all` 下会直接失败，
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
- AC 里的 "X or Y" 必须写成 "X and Y"；不能让盲区在 or 之间搬家。
- `未执行的检查` 必须点名"要求的全量/套件没跑"，否则 closeout 视为未完成。

**成本**：一条 verify 门 + 三条评审规则，接近零。
**不赌**：新账本、新 gate、再加一段"请注意"；11-13 已经证明提醒会被读过就忘。

## 5. 决定规则

- **何时 promote**：家族在本波 ≥2 张卡，**或**已有"绿着但盲"的具名资产。这是两个证据条件，
  不是 AC 里的逃生门；它的代价是 F5 这种单卡家族也会入选（本轮就选了）。
- **资产门槛**：指明 owner 谓词；在 spec/checks 车道；有 known-bad fixture 或 mutant；单次
  <2s；否则留在 `probes/` 并写明 on-demand 的消费者。
- **上限**：2–3 个 agent-day；pilot 只做 F1/F3/F4/F5 四族；F2a/F6 单开或随 fix，不塞进 pilot。
- **优先级**：F1 读者普查（复发最高）→ F3 字节计数 → F4 蜕变对 + 枚举 → F5 降级 fixture →
  F2a（最贵，单开）→ F6（随 358/360 的 fix）。
- **顺序**：规则 → pilot → 账本。账本用 pilot 落地的字段/视图，避免把研究自己的手工分类
  当第一手数据。
- **反模式**：为每个 bug 建一个家族资产；为覆盖率加 gate；把探针升成 gate；用"or"写 AC；
  把"2–3 天"写成"顺手就做"。

## 6. 可证伪点

**下一波已经给出了一半答案**：361–367 是 release/upgrade/migrate 家族，0/7 落在 F1–F6。
这**不是** loop 失败，而是它的边界：loop 只防复发，不防新家族。所以结论要写成两条：
(a) 复发家族用资产防；(b) 新家族继续靠探索，不要用 loop 冒充全能。若下一波**同族**仍出现，
才是 loop 没用的证据。

**替代解释**：这是一个一个月大的产品在高频探索下的正常波次；24 张里 15 张是 P2，伤害有限；
charter 又是照着旧分类设计的，命中同类有选择偏差。这个解释有一半成立，所以赌注要小
（2–3 天），但不该是零——357–360 是修复轮自己长出来的，不受 charter 选择影响。

- 下一波**同族**新卡的 `本该红的检查` 里 space/entry 占比 **<25%**（这波 60%），绿着但盲
  **≤2**（这波 11），execution 仍为 0。
- 同族 60 天内不再出新卡（class graduation 的验收）；若下一波**同族**仍出新卡，缩回 per-card。
- `census` 进 `verify:fast` 后，单次增量 **<1s**；否则另开卡回退，不改 AC。
- F2a 若需要 >3 个 stub 才能确定性，保留 `runtime/explore/c4` 的 repro，不强行入库；
  pilot 只做非宿主 pid + 换 workspace 两例。

## 7. 修复轮给的证据（357–360）：弱证据，但够用

研究期间，卡群从 20 长到 24：357 是 F1 的第 5 个读者（navigation）；358–360 是 344 的锁兄弟
（restore/purge 不入锁、失败文案、清锁不在 finally）。

- 344 的修复把锁放在 `archiveCase` 的 call site，而不是 `withCaseMove` 骨架；review 于是找出
  3 个兄弟。**这是"修法的边界选错了"，不是"per-bug fix 必然失败"的普遍规律。**
- 337/353 的修复只关了 projection/probe，navigation 在 review 才被发现；同理。
- 357 的 `本该红的检查` 是空的（P2 允许）——家族里最新的一张卡没有回答"哪条检查该红"，
  而答案正是"读者普查"。P2 豁免在这里刚好放过了最该被问的那一格。

另外两处"盲区是配置出来的"：`tools/dev/*.sh` 不在 `document-only.mjs` 的 `PROD_SCAN_DIRS`，
也不在任何测试车道；`session-log.mjs` 对 `no-raw-case-fs` 豁免。launcher 的 5 张卡和 F3 的
4 张卡正好落在这两个豁免里——不是没人想测，是它们不在任何仪器的扫描面里。

review 能找出来是好事；问题是它们在 review 才被找出来，而不是在下一波之前由家族资产找出来。

## 8. 未决问题

1. **预算**：2–3 个 agent-day 是否接受？超出就把 pilot 砍到 F1 + F3。
2. **`family` 的写入面**：frontmatter 加 `family: <rule-slug>`。`setFrontmatter` 会保留未知键，
   `backlog:move` 不会丢字段；要改的是 `tools/backlog/templates/bug.md` 与
   `_backlog/AGENTS.md` 的 `Frontmatter is the state` 段。
3. **`census` 的落点已定**：`verify:fast`；若增量 ≥1s，另开卡回退。
4. **`test:mutants` 的 dirty 行为**：现在 dirty 时 exit 2，没有可读的"因 dirty 跳过"；
   要不要在 ledger change 里顺手让它报告原因？基线本身已于 `9d4e47be` 重记 54/54。
5. **F2a/F6 的归属**：本卡只写条件与最小资产，不承诺本轮落地。
6. **339 已修、change 已归档**：[2026-12-03-cockpit-route-authorization](../../../openspec/changes/archive/2026-12-03-cockpit-route-authorization/proposal.md)
   已把写路由接到宿主 `requestRejection`；本卡不重复鉴权修复，只把它的负例当作 F2b 的资产。
