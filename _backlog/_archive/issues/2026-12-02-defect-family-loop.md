---
status: 已结
opened: 2026-12-02
type: Task
review: agent
reviewed: 2026-12-03
reviewer: subagent:f01f6b7d-c11a-4380-892d-0205476b2a77
review_note: APPROVE: family ledger + escape-rate --families + hygiene censusErrors verified (tests/checks 97/97, full test spec/e2e/entry 100% pass, verify:fast PASS)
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

- **卡群（已更新至 `HEAD`）**：R1（`BUG-337`–`360`，24 张）与 R2（`BUG-361`–`424`，64 张）共 **88 张 BUG 卡已全部修完归档**，`_backlog/bugs/` 目前为 **0 张活卡**。
- **家族（R1 原分母）**：F1 读者复写（5）、F2a launcher 报告事实（5，P1 仅 348）、F2b 路由鉴权（1）、F3 会话读策略（4）、F4 语言/数值（4）、F5 按段降级（1）、F6 锁覆盖/放置（4）。
- **R2 期间已补齐的资产（不再重复建设）**：
  - **F1**：`BUG-357`（`navigation-decision-authority`）与 `BUG-369..375/377`（`projection-reader-single-owner`）已收口第 5 个读者与 `probes/e2e/consistency.mjs` 盲区，并在 `tests/lib/cockpit/consistency-oracle.spec.mjs` 落地 6 类 oracle 断言（仅缺一条“committed known-bad fixture workspace 验证 `consistency` 命令行判红”的端到端固定点）。
  - **F2a**：`BUG-338/340/348/349/350/404/405` 已在 `2026-12-03-dev-gui-launcher-integrity` 落地，`tests/checks/dev/fresh-start.test.mjs` 已具备 `BSIM_GUI_STATE`、per-state log、`pid`/`port` 校验与切工作区停旧宿主回归；原“单开 2–3 天 change”已自然完成。
  - **F2b**：`BUG-368` 已在 `tests/contracts/dsh-loader-composition.spec.mjs` 补齐真实 Cordis Loader 严格代理回归。
  - **F3**：`tests/lib/evidence/session-log-cost.spec.mjs` 已落地 `readFileSync <= 2` 与 `openSync/readFileSync === 0` 计数断言；仍缺一条 `N=10 vs N=100` 的 `fs.readSync` 字节级缩放断言。
  - **F4**：`BUG-352` 已在 `tests/contracts/cockpit-client.spec.mjs` 落地 `DECISION_OPTIONS` / `DECISION_TYPES` 全枚举，`tests/lib/gates/bilingual-gates.spec.mjs` 已覆盖中英门禁对称；仍缺门禁层的货币/数值书写 metamorphic 对（`calc` 量纲/符号定义域契约另由 `2026-12-03-calc-unit-consistency-and-sign-domain-contract` 承接）。
  - **F5**：`BUG-351/382` 已在 `tests/lib/cockpit/cockpit-process.spec.mjs` 落地 6 个非账本产物的 escaping-symlink 按段降级断言。
  - **F6**：`BUG-358/360/384..391` 已全部修完归档（`tests/lib/run/lock-internals.spec.mjs` + `tests/cli/concurrency.e2e.mjs`）；唯一未持锁路径 `bsim check` 失败写 `logs/checks.md` 由 `2026-12-02-check-command-writes-check-log-without-lock` 承接。
- **现场**：`censusErrors()` 当前返回 `[]`（0 错误）；`checks/mutants/run.mjs` 共 54 个变异体（`M1`–`M54`，dirty 时 exit 2）。
- **339 已修、change 已归档**：[2026-12-03-cockpit-route-authorization](../../openspec/changes/archive/2026-12-03-cockpit-route-authorization/proposal.md)。

## 未决问题

1. **范围瘦身**：F1 第 5 读者、F2a、F2b、F4 字典枚举、F5 与 F6 已随 R1/R2 修复波次落地；本卡只承接剩余三件最小增量（规则、剩余种子、账本）。
2. **`family` 的写入面**：bug 卡 frontmatter 加 `family: <rule-slug>`。`setFrontmatter` 会保留未知键，`backlog:move` 不会丢字段；需更新 `tools/backlog/templates/bug.md` 与 `_backlog/AGENTS.md` 的 `Frontmatter is the state` 段。
3. **`census` 的落点**：挂到 `verify:fast`（`checks/gates/hygiene.mjs` 或 `checks/verify/verify.mjs` 的 fast 门）；若单次增量 ≥1s，另开卡回退。

## 下一步

- [ ] 刷新基线并转为 `待落地`，按 `Change map` 依次落地三件：`probe-evidence-rule` → `family-oracle-pilot`（剩余种子）→ `defect-family-ledger`。
- [ ] 结卡后同步归档上游研究 `_backlog/research/2026-12-02-prevention-odds/`。

## 方案与取舍

### 选项

- **A. 只修 BUG 不补方法与家族账本**（现状）：R1+R2 88 张卡已全修完，但如果测试/探针证据规则和家族聚合视图不固化，下一轮同机制家族仍可能带着盲资产逃逸。
- **B. 新建测试资产大项目**：生成器框架、新 CI job、新 gate。不选：doctrine 明确不新增常驻 ledger/gate，成本 > 收益。
- **C. 规则 + 剩余种子 + 家族视图（选）**：用现有 seam，不新增 gate 文件；把 R2 已落地的 F1/F2a/F2b/F4-enum/F5/F6 从本卡工作量里剥离，只补真正仍缺失的增量。

### 三件（按 `HEAD` 裁减后的净增量）

1. **`probe-evidence-rule`（docs/方法，先做；预期 class: skip_specs）**
   - 被引用为证据的探针必须有 committed known-bad fixture；**fix 里出生的探针不能是该 fix 的唯一端到端证据**。
   - AC 里的 "X or Y" 必须写成 "X and Y"；盲区不能在 or 之间搬家。
   - `未执行的检查` 必须点名要求的全量/套件没跑；`未执行: none` 只在真的全跑过时成立。
   - 落点：`openspec/methods/bug-fix.md`、`docs/engineering/testing.md`、change 模板的 Delivery Record 说明。

2. **`family-oracle-pilot`（test assets 剩余种子；预期 class: skip_specs）**
   - **F1**：[consistency-oracle.spec.mjs](../../tests/lib/cockpit/consistency-oracle.spec.mjs) 与 [navigation.mjs](../../packages/bizsim-pack/src/lib/navigation.mjs) 的两类读者回归已随 R2 落地；补一条 committed known-bad fixture workspace 验证 `probes/e2e/consistency.mjs` 命令行端到端判红（`exit 1`）的固定点测试。
   - **F3**：在 [session-log-cost.spec.mjs](../../tests/lib/evidence/session-log-cost.spec.mjs) 补一条 `N=10 vs N=100` 的 `fs.readSync` 字节级缩放断言（不靠 wall time）。
   - **F4**：[cockpit-client.spec.mjs](../../tests/contracts/cockpit-client.spec.mjs) 已枚举 `DECISION_OPTIONS`/`DECISION_TYPES`，[bilingual-gates.spec.mjs](../../tests/lib/gates/bilingual-gates.spec.mjs) 已测中英对称；补一条门禁层的语种/币种/数值书写 metamorphic 对，证明只换无关表征不翻转门禁结论。
   - （F5 escaping-symlink 按段降级已在 [cockpit-process.spec.mjs](../../tests/lib/cockpit/cockpit-process.spec.mjs) 落地，不再重复。）

3. **`defect-family-ledger`（tooling/流程；预期 class: skip_specs，不改运行时包代码）**
   - bug 卡 frontmatter 加 `family: <rule-slug>`（`tools/backlog/templates/bug.md` + `_backlog/AGENTS.md`）；对 R1+R2 历史波次（`BUG-337..424`）用一份 **committed 静态映射**（归档卡不改写；这是账本，不是第二个状态源）。
   - `escape-rate` 增 `--families`（或 JSON `families` 段），输出 family/owner/asset/status；barrier 保留为副轴。它是现有 analyzer 的一个视图，不是新文件。
   - 把 `censusErrors()` 挂到 `verify:fast`（`checks/gates/hygiene.mjs`）；这是现有检查换边界，不是新 gate。

### 其余两族（R2 已落地，保留归档追溯）

- **F2a（launcher）**：原缺的 `BSIM_GUI_STATE` seam、per-state log、`pid`/`port` 校验与切工作区停旧宿主均已在 `2026-12-03-dev-gui-launcher-integrity` 随 `BUG-338/340/348/349/350/404/405` 落地。
- **F6（锁）**：`withLock` 原子抢占与 write-side 持锁骨架均已在 `2026-12-03-lock-primitive-atomic-claim`、`2026-12-03-cli-writer-lock-and-toctou`、`2026-12-03-case-copy-lock-filter-and-export-excl` 随 `BUG-358/360/384..391` 落地。

### 不做什么

- 不把 `consistency` 探针塞进 CI 当 gate；不新增 gate 文件；不新增第二个状态账本。
- 不为每个 bug 建家族资产；不按文件加 mutant 凑数；不为覆盖率加 gate。
- 不动 `vendor/dsh`；不重复 F1/F2a/F2b/F5/F6 已落地资产。

## 验收标准

- **AC1（规则）**：`probe-evidence-rule` 的文档/模板改动落地；三条规则可在 review 时机械引用；`pnpm openspec:check` 绿。
- **AC2（剩余 F1/F3/F4 种子）**：`consistency` CLI known-bad fixture 端到端判红、`session-log-cost` `N=10 vs N=100` `fs.readSync` 字节缩放、门禁层 metamorphic 对各自在反向补丁下红、恢复绿。
- **AC3（账本）**：`family` 在 `bug.md` 模板和 `_backlog/AGENTS.md` 落地；`BUG-337..424` 静态映射 + 后续 live 卡的 `family` 字段可被 `escape-rate --families` 聚合；`censusErrors()` 在 `verify:fast` 生效；`pnpm test` 与 `pnpm verify:fast` 绿。
- **AC4（约束）**：没有修改 `vendor/dsh`；没有新增 gate 文件/第二个账本；`pnpm verify` / `pnpm test` / `pnpm openspec:check` 绿；涉及 `checks/gates/` 的 change 走独立 `reviewer: subagent:<id>` 或 `review: user`。

## Change map

- change_count: 3
- changes: probe-evidence-rule, family-oracle-pilot, defect-family-ledger
- why_this_many: 三件独立可验收——规则（docs）、剩余种子（测试资产）、账本（tooling/流程）；F2a/F6 已在 R2 归档。
- not_split_because: 三件共享同一个判断"家族是单位"；pilot 补齐剩余机制种子，账本再固化字段与视图。
- landing_order: probe-evidence-rule → family-oracle-pilot → defect-family-ledger

### 每件的可观察断言

| change | 预期 class | 可观察断言 | 反例 |
|---|---|---|---|
| probe-evidence-rule | skip_specs | 被引用的探针带 committed known-bad fixture；AC 里的 "or" 在 review 被拦 | 删掉 fixture，引用被标红 |
| family-oracle-pilot | skip_specs | `consistency` CLI、F3 字节计数、F4 metamorphic 对在反向补丁下红 | 撤掉字节计数或探针判定，spec 红 |
| defect-family-ledger | skip_specs | `escape-rate --families` 打印 family/owner/asset；census 在 `verify:fast` 边界红 | 去掉 `family` 映射，卡变成 unmapped |

## 落地关联

- change: `probe-evidence-rule` (archived 2026-12-03)
- change: `family-oracle-pilot` (archived 2026-12-03)
- change: `defect-family-ledger` (archived 2026-12-03)
- AC1: `openspec/methods/bug-fix.md` (Step 8) + `docs/engineering/testing.md` + `openspec/schemas/bizsim/templates/tasks.md` (`openspec:check` + `doc-contract.spec.mjs` + `openspec-flow.test.mjs` 99/99 pass)
- AC2: `tests/fixtures/consistency-known-bad/` + `tests/lib/cockpit/consistency-oracle.spec.mjs` + `tests/lib/cockpit/cockpit.e2e.mjs` + `tests/lib/evidence/session-log-cost.spec.mjs` + `tests/lib/gates/bilingual-gates.spec.mjs` (64/64 pass)
- AC3: `tools/backlog/templates/bug.md` (`family`) + `_backlog/AGENTS.md` + `probes/analyze/defect-families.json` + `probes/analyze/escape-rate.mjs` (`--families`) + `checks/gates/hygiene.mjs` (`censusErrors`) + `tests/checks/analyze/escape-rate.test.mjs` + `tests/checks/gates/repo-gates.test.mjs` (97/97 pass, `verify:fast` PASS)
- AC4: 0 edits to `vendor/dsh/`, 0 new gate files, 0 duplicate backlog state ledgers; `openspec:check` PASS, independent subagent reviews on `family-oracle-pilot` and `defect-family-ledger`
