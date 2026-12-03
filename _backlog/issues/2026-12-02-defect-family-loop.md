---
status: 推敲中
opened: 2026-12-02
type: Task
---

# Issue: 把预防的单位从防线/文件换成缺陷家族：账本、种子与证据纪律

## 问题与期望结果

上游研究：[prevention-odds](../research/2026-12-02-prevention-odds/README.md)
（逐卡证据：[wave-evidence](../research/2026-12-02-prevention-odds/2026-12-02-wave-evidence.md)；
前四轮复盘：[prior-art](../research/2026-12-02-prevention-odds/2026-12-02-prior-art.md)）。

**问题**。12-02 的 24 张卡（BUG-337..360）里，至少一半不是"测试太少"，而是**资产的单位不对**：

- **复发**：7 个家族里，F1/F2a/F4 与 306–336 的分类**同机制**，F3 是**半同**（无界半边），
  F6 是**同区域、机制新**；只有 F2b（路由鉴权）与 F5（按段降级）是全新的。
- **空间**：20 张的 `## 本该红的检查` 有 **12–13/20** 落在 space/entry（346 可归任一边），
  **0/20** 是 execution。不是"没跑"，是这一格没铺，或夹具绕过了 seam。
- **绿着但盲**：9 张有一个具名、跑过、仍然绿的资产（337/339/344/345/347/351/352/353 +
  343 的产品门禁）；354 的资产本身是错的；再加 358/359 两张"只断言成功"的并发用例。
  合计 **11 张绿着但盲 + 1 张资产错**。
- **仪式满分**：近 7 天 `shouldRed` 100%（80/80）、`永久回归` 100%，同期 80 张卡、45 张 P1。
- **"修复轮长兄弟"只作弱证据**：357 是 F1 的第 5 个读者；358–360 是 344 的锁兄弟。这是
  **正常的 review 发现**，它证明的是"344 的修法把锁放在 call site 而不是骨架"，不是
  "per-bug fix 必然失败"的普遍规律。
- **下一波已经来了**：361–367（7 张，全 P2，全 `调查中`）是 release/upgrade/migrate/manual 家族，
  **0/7 落在 F1–F6**。这正好命中研究自己写的证伪点的一半：家族 loop 防复发，不防新家族。

**期望结果（Goal）**：

1. **只对复发家族**：下一波同族新卡里，space/entry 占比 <25%（这一波 60%），绿着但盲 ≤2
   （这一波 11），execution 仍为 0；同族 60 天不再出新卡。新家族不在本卡的验收范围。
2. 每个 pilot 家族有一个 <2s 的 spec oracle/fixture，能在下一波之前红；新 bug 卡带
   `family` 字段，账本能回答"这一族有没有主"。
3. **不新增 gate 文件**；只做三件事：一个新 frontmatter 字段、一个 `escape-rate` 视图、
   把现有 `censusErrors()` 移到 `verify:fast`。上限 **2–3 个 agent-day**。

## 当前情况

- **卡群**：24 张（337–360）；6 已归档、4 修就绪、14 调查中；P1 9 / P2 15；无 P0。
  另有 361–367 七张 P2（release/upgrade/migrate），不计入本卡的家族分母。
- **家族**：F1 读者复写（5）、F2a launcher 报告事实（5，P1 仅 348）、F2b 路由鉴权（1）、
  F3 会话读策略（4）、F4 语言/数值（4）、F5 按段降级（1）、F6 锁覆盖/放置（4，其中 359
  是失败可诊断，严格说是第二小族）。
- **已有资产**：`tests/lib/cockpit/consistency-oracle.spec.mjs`、`cockpit-blocked.spec.mjs`、
  `tests/lib/evidence/session-log-cost.spec.mjs`、`tests/cli/concurrency.e2e.mjs`、54 个变异体、
  `escape-rate`、`baseline-guard`、`suite-census`、`coverage-baseline`。
- **缺口**：F1 第 5 个读者未收；F3 无字节计数；F4 无 metamorphic、无 `DECISION_TYPES` 枚举；
  F5 无降级用例；F2a/F6 需要更大的 asset（见 §其余两族）。
- **现场**（HEAD `5a025cf4`）：`censusErrors()` 1 条（`routes-adversarial.spec.mjs` 7→8，来自
  339 修复）；`pnpm test --all` 会因此失败。变异体 54/54（`6445eaf9` / digest `bf4012df`），
  但 `test:mutants` 要求干净树，dirty 时 exit 2。
- **339 已修、change 已归档**：[2026-12-03-cockpit-route-authorization](../../openspec/changes/archive/2026-12-03-cockpit-route-authorization/proposal.md)；
  本卡不重复鉴权修复，只引用它的负例作为 F2b 的资产。

## 未决问题

1. **预算**：2–3 个 agent-day 是否接受？超出就把 pilot 砍到 F1 + F3 两件。
2. **`family` 的写入面**：bug 卡 frontmatter 加 `family: <rule-slug>`。`setFrontmatter` 会保留
   未知键，`backlog:move` 不会丢字段；需要改的只是 `tools/backlog/templates/bug.md` 与
   `_backlog/AGENTS.md` 的 `Frontmatter is the state` 段。是否接受这条 doctrine 编辑？
3. **`test:mutants` 的 dirty 行为**：现在 dirty 时 exit 2，没有可读的"因 dirty 跳过"；
   要不要在 ledger change 里顺手让它报告原因？
4. **`census` 的落点已定**：`verify:fast`；若单次增量 ≥1s，另开卡回退，不改本 AC。
5. **F2a / F6 的归属**：本卡只做到"条件与最小资产写明"，不承诺本轮落地（见 §其余两族）。

## 下一步

- [ ] 用户拍板未决问题 1 与 2（预算、doctrine 编辑）。
- [ ] 拍板后按 `Change map` 的顺序起三个 change：规则（便宜、止血）→ pilot（证明形状）→
      账本（把 pilot 的字段与视图固化）。
- [ ] pilot 后按 §验收标准 的指标决定 F2a / F6 是否单开 change。

## 方案与取舍

### 选项

- **A. 只修 24 张卡，不做资产**（现状）。不选的理由不是"per-bug 一定失败"，而是：同一族在
  修复后几小时内仍被 review 找出兄弟（357–360），且 11 张卡的资产绿着但盲；per-bug 资产
  不会在**下一波之前**变红。
- **B. 新建测试资产大项目**：生成器框架、新 CI job、新 gate。不选：15/24 是 P2，doctrine
  明确不新增常驻 ledger/gate，成本 > 收益，且会把"家族"变成第二个需要维护的账本。
- **C. 一个字段 + 一个视图 + 一个 pilot**（选）：用现有 seam，不新增 gate 文件；先 pilot，
  再用指标决定扩展。

### 三件

1. **`probe-evidence-rule`（docs/方法，先做；预期 class: skip_specs）**
   - 被引用为证据的探针必须有 committed known-bad fixture；**fix 里出生的探针不能是该 fix 的
     唯一端到端证据**。
   - AC 里的 "X or Y" 必须写成 "X and Y"；盲区不能在 or 之间搬家。
   - `未执行的检查` 必须点名要求的全量/套件没跑；`未执行: none` 只在真的全跑过时成立。
   - 落点：`openspec/methods/bug-fix.md`、`docs/engineering/testing.md`、change 模板的
     Delivery Record 说明。

2. **`family-oracle-pilot`（test assets；预期 class: skip_specs）**
   - **F1**：拆两类读者，不混用一个断言——
     (i) **决定提供者**：`projection.pendingHitl`、`navigation.nextAction`；断言
     `offerable === {o | decisionRejection(...) === null}`；
     (ii) **终态/请求读者**：`ledger.pendingBlockRequest`、`navigation.phaseSkill`（在
     `src/lib/`，不是 cockpit）；断言 `status ∈ {blocked,superseded}` 时不产生"可记决策"的
     请求/建议。committed fixture workspace（superseded + legacy + closed）+ spec 断言 probe
     的 `judge()` 给出 `failing === 1`。
   - **F3**：字节计数断言（N=10 vs N=100，`fs.readSync` 计数；不靠 wall time）+ 坏 group 只跳过
     不致命。`probe-reads.mjs` 是 `runtime/explore/c3` 的未跟踪脚本，**要重写，不是搬运**。
   - **F4**：metamorphic 对（语言/币种/数值书写）+ 从 `DECISION_TYPES`/`DECISION_OPTIONS`
     枚举词典键；只换语言，门禁结论不得翻转。
   - **F5**：一个 escaping-symlink 的降级 fixture：坏 artifact 只坏自己那一段，断言不是 400。
   - 产出 pilot 指标：新增资产数、红/绿、census 是否绿、`pnpm test` 时长增量。

3. **`defect-family-ledger`（tooling/流程；预期 class: contract）**
   - bug 卡 frontmatter 加 `family: <rule-slug>`（模板 + `_backlog/AGENTS.md`）；对 24 张
     已有的卡用一份 **committed 静态映射**（归档卡不改写；这是账本，不是第二个状态源）。
   - `escape-rate` 增 `--families`（或 JSON `families` 段），输出 family/owner/asset/status；
     barrier 保留为副轴。它是现有 analyzer 的一个视图，不是新文件。
   - 把 `censusErrors()` 挂到 `verify:fast`；这是现有检查换边界，不是新 gate。

### 其余两族（本轮不落地，写明条件）

- **F2a（launcher，5 张）**：成本最高，不是"seam 已在"——`freshRoot()` 只假 `dsh` 二进制，
  没有 `kill -0` / `lsof` / `curl` stub，`gui.sh` 也没有 `BSIM_GUI_STATE` 测试 seam。
  最小资产是 2 例（非宿主 pid、换 workspace），需要新 stub；建议单开 change，2–3 天，
  不塞进本 pilot。
- **F6（锁，4 张）**：最小修法不是给 restore/purge 各加锁，而是把锁放进
  `withLockedCaseMove` 骨架 + `deps` seam；359 的失败可诊断另做一例。随 358/360 的 fix 落地。

### 不做什么

- 不把 `consistency` 探针塞进 CI 当 gate；不新增 gate 文件；不新增第二个状态账本。
- 不为每个 bug 建家族资产；不按文件加 mutant 凑数；不为覆盖率加 gate。
- 不动 `vendor/dsh`；不重复 339 的鉴权修复。

## 验收标准

- **AC1（规则）**：`probe-evidence-rule` 的文档/模板改动落地；三条规则可在 review 时机械引用；
  `pnpm openspec:check` 绿。
- **AC2（F1）**：决定提供者与终态读者的两类断言分开落地；fixture workspace 的 `judge()`
  断言 `failing === 1`；反向补丁下红、恢复绿。
- **AC3（F3/F4/F5）**：字节计数（N=10 vs N=100）、metamorphic 对 + `DECISION_TYPES` 枚举、
  escaping-symlink 降级，三件各自反向补丁红、恢复绿。
- **AC4（账本）**：`family` 在模板和 `_backlog/AGENTS.md` 落地；24 张的静态映射 + 18 张 live
  卡的字段可被 `escape-rate` 聚合；`censusErrors()` 在 `verify:fast` 生效；`pnpm test --all` 绿。
- **AC5（约束）**：没有修改 `vendor/dsh`；没有新增 gate 文件/第二个账本；`pnpm verify` /
  `pnpm test` / `pnpm openspec:check` 绿；review 按 change class（`checks/gates/`/`CHARTER.md`/
  seam gate|protocol|state 才强制 user；独立 `reviewer: subagent` 是自愿加严）。
- **AC6（延后）**：F2a / F6 各自的条件、最小资产与预估写在 `## 其余两族`，并在本卡 `已结` 前
  确认它们已单开卡或随 fix 落地。

## Change map

- change_count: 3
- changes: probe-evidence-rule, family-oracle-pilot, defect-family-ledger
- why_this_many: 三件独立可验收——规则（docs）、pilot（测试资产）、账本（tooling/流程）；
  F2a/F6 单开或随 fix，不塞进这三件。
- not_split_because: 三件共享同一个判断"家族是单位"；pilot 先证明字段与断言的形状，账本再固化。
- landing_order: probe-evidence-rule → family-oracle-pilot → defect-family-ledger →
  按 pilot 指标决定 F2a/F6。

### 每件的可观察断言

| change | 预期 class | 可观察断言 | 反例 |
|---|---|---|---|
| probe-evidence-rule | skip_specs | 被引用的探针带 committed known-bad fixture；AC 里的 "or" 在 review 被拦 | 删掉 fixture，引用被标红 |
| family-oracle-pilot | skip_specs | F1/F3/F4/F5 的 spec 在反向补丁下红 | 撤掉谓词/字节计数，spec 红 |
| defect-family-ledger | contract | `escape-rate` 打印 family/owner/asset；census 在提交边界红 | 去掉 `family` 字段，卡变成 unmapped |
