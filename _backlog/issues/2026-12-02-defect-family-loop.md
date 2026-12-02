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

**问题**。12-02 的 24 张卡（BUG-337..360）说明的不是"测试太少"，是**资产的单位不对**：

- 5/7 族在 306–336 的回顾里已经被命名；**12/20** 的 `## 本该红的检查` 是 space/entry，
  **0/20** 是 execution；至少 **11/24** 有一张跑过、还是绿的资产。
- 修复轮自己又长出 357–360：F1 的第 5 个读者（`navigation.mjs::nextAction`/`phaseSkill`）+
  3 个 archive-lock 兄弟（restore/purge 不入锁、失败文案、清锁不在 finally）。per-bug fix
  不关家族。
- 现有仪器都回答**邻近**的问题：账本按 barrier、变异体按文件、覆盖率按行数、`先红检查` 按卡、
  单拥有者按写者；没有一件回答"这条规则被几个读者复写，谁该拥有让它红的 oracle"。
- 近 7 天 `shouldRed` 100%（80/80）、`永久回归` 100%，同期 80 张卡、45 张 P1：**仪式满分，
  逃逸照常**。

**期望结果（Goal）**：

1. 下一波新卡：space/entry 占比 **<25%**（这波 60%），绿着但盲 **≤2**（这波 ≥11），
   execution 仍为 0；同族 60 天内不再出新卡。
2. 账本能按 **family（规则 + owner + readers）** 回答"这一族有没有主"；每个入选家族有一个
   <2s 的 spec oracle/fixture，能在下一波之前红。
3. 不新增常驻 gate/账本；上限 **1–2 个 agent-day**；先做有界 pilot（F1 + F2a），其余四族
   随各自的 bug fix 落地。

## 当前情况

- **卡群**：24 张（337–360）；5 已归档、5 修就绪、14 调查中；P1 9 / P2 15；无 P0。
- **家族**：F1 读者复写（5）、F2a launcher 报告事实（5）、F2b 路由鉴权（1）、F3 会话读策略（4）、
  F4 语言/数值（4）、F5 按段降级（1）、F6 锁覆盖/放置（4）。
- **已有资产**：`tests/lib/cockpit/consistency-oracle.spec.mjs`、`cockpit-blocked.spec.mjs`、
  `session-log-cost.spec.mjs`、`tests/cli/concurrency.e2e.mjs`、54 个变异体、`escape-rate`、
  `baseline-guard`、`suite-census`、`coverage-baseline`。
- **缺口**：F1 第 5 个读者未收；F2a 5 张无负例；F3 无字节计数；F4 无 metamorphic；
  F5 无降级用例；F6 锁不在骨架。
- **现场**：`censusErrors()` 3 条（`concurrency.e2e.mjs` 4→5、`case-archive.spec.mjs` 16→17
  来自 BUG-344 修复提交 `45ca4bf3`；`routes-adversarial.spec.mjs` 5→7 来自未提交的 339 修复），
  `pnpm test --all` 会直接失败；`checks/mutants/baseline.json` 停在 `ecadbef9` /
  `packDigest 9e12a9d4`，当前树 dirty、digest 不同，`test:mutants` 会 exit 2。
- **339 已有在飞 change**：[cockpit-route-authorization](../../openspec/changes/cockpit-route-authorization/proposal.md)；
  本卡不重复鉴权修复，只引用它的负例作为 F2b 的资产。

## 未决问题

1. **先做哪一族**：建议 F1 读者普查 + F2a 四例；只允许一件时选 F1（复发最高、资产最薄）。
2. **`family` 放哪**：bug 卡 frontmatter 加 `family: <rule-slug>`（可被账本聚合），还是只在
   `## 修复编组` 写一行（零 schema 变动）？建议前者，先用一张手工表验证一版。
3. **census 进 `verify:fast` 还是 pre-push**：前者能挡住已提交的漂移，后者只挡推送；
   建议前者，先测单次增量 <1s。
4. **mutant baseline 现在 re-record**，还是等 pilot 资产落地一起？建议随 pilot 的 change 在
   干净树单独提交，避免两次重记。
5. **预算 1–2 个 agent-day 是否接受**；超出就不做 F3/F4/F5/F6 的资产，只保留规则与账本。

## 下一步

- [ ] 用户拍板未决问题 1 与 5（先做哪族、预算上限）。
- [ ] 拍板后按 `Change map` 的顺序起三个 change；先写规则（便宜、止血），再账本（度量），
      再 pilot（证明形状）。
- [ ] pilot 后按 §验收标准 的指标决定 F3/F4/F5/F6 是随 bug fix 落地，还是再开一个后续 change。

## 方案与取舍

### 选项

- **A. 只修 24 张卡，不做资产**（现状）。不选：357–360 已证明 per-bug 不关家族；F1 修完仍在
  review 里找到第 5 个读者。
- **B. 新建测试资产大项目**：生成器框架、新 CI job、新 gate。不选：P2 占 15/24，doctrine 明确
  "不新增常驻 ledger/gate"，成本 > 收益，且会把"家族"变成第二个需要维护的账本。
- **C. 三件小资产 + 三条边界规则**（选）：用现有 seam，不新增 gate；先 pilot 再用指标决定扩展。

### 三件

1. **`probe-evidence-rule`（docs/方法，先做）**
   - 被引用为证据的探针必须有 committed known-bad fixture；**fix 里出生的探针不能是该 fix 的
     唯一端到端证据**。
   - AC 里的 "X or Y" 必须写成 "X and Y" 或 "X，Y only if Z"；盲区不能在 or 之间搬家。
   - `未执行的检查` 必须点名要求的全量/套件没跑；`未执行: none` 只在真的全跑过时成立。
   - 落点：`openspec/methods/bug-fix.md`、`docs/engineering/testing.md`、change 模板的
     Delivery Record 说明。

2. **`defect-family-ledger`（tooling/流程）**
   - bug 卡 frontmatter 加 `family: <rule-slug>`；`escape-rate` 增 `--families`（或 JSON
     `families` 段），按 family/owner 聚合，barrier 保留为副轴。
   - 每波 triage 输出：family / cards / owner / asset / status；没有资产的 family 可见
     （报告，不 gate）。
   - 把 `censusErrors()` 挂到 `verify:fast` 的现有检查列表（或 pre-push，按未决问题 3）；
     这是现有检查换边界，不是新 gate。

3. **`family-oracle-pilot`（test assets，证明形状）**
   - **F1**：读者普查（grep `state.phase` / `status` / `DECISION_TYPES` 的决策点），
     `projection` / `pendingBlockRequest` / `navigation` 逐一 import `decisionRejection`；
     committed fixture workspace（superseded + legacy + closed）+ spec 断言 probe 的
     `judge()` 给出 `failing === 1`；表驱动 spec 断言 `offerable === writer 接受`。
   - **F2a**：`fresh-start.test.mjs` 的 `freshRoot()` seam 加 4 例——非宿主 pid、换 workspace、
     双 launcher、`--verify` 验的是请求的 workspace；每例反向补丁必红。
   - 产出 pilot 指标：新增资产数、红/绿、census 是否绿、`pnpm test` 时长增量。

### 其余四族

- F3/F4/F5/F6 的资产**随各自的 bug fix 落地**，不另开大 change；本卡只要求：
  - F3 的 fix 带字节计数断言（N=10 vs N=100）；
  - F4 的 fix 带 metamorphic 对（只换语言/币种/数值书写）；
  - F5 的 fix 带 escaping symlink 的降级用例；
  - F6 的 fix 把锁放进 `withLockedCaseMove` 骨架 + `deps` seam，并断言"所有退出路径归档副本无锁"。
- 每张卡的 `永久回归` 指向**家族资产**，不是一次性用例。
- pilot 的指标决定是否把它们收进一个后续 change。

### 不做什么

- 不把 `consistency` 探针塞进 CI 当 gate；不新增常驻 ledger/gate。
- 不为每个 bug 建家族资产；不按文件加 mutant 凑数；不为覆盖率加 gate。
- 不动 `vendor/dsh`；不重复 339 的鉴权修复。

## 验收标准

- **AC1（规则）**：`probe-evidence-rule` 的文档/模板改动落地；三条规则可在 review 时机械引用；
  `pnpm openspec:check` 绿。
- **AC2（账本）**：`escape-rate` 能按 family 聚合 24 张卡，输出 family/owner/asset 三列；
  没有资产的 family 可见；不新增 gate；`pnpm verify` 绿。
- **AC3（F1 pilot）**：读者普查覆盖 projection/pendingBlockRequest/navigation；fixture workspace
  的 `judge()` 断言 `failing === 1`；表驱动 spec 的 `offerable === accepted` 在反向补丁下红、
  恢复绿。
- **AC4（F2a pilot）**：4 个负例在 `fresh-start.test.mjs` 落地，每个反向补丁红、恢复绿；
  `--verify` 验的是请求的 workspace。
- **AC5（边界）**：`censusErrors()` 在 `verify:fast`（或 pre-push，按未决问题 3）生效；
  `pnpm test --all` 在 HEAD 绿；mutant baseline 在干净树 re-record 且 54/54。
- **AC6（约束）**：没有修改 `vendor/dsh`；没有新增常驻 gate/账本；`pnpm verify` / `pnpm test` /
  `pnpm openspec:check` 绿；review 按 change class（触碰 `checks/`/`openspec/methods/` 需
  `review: user` 或独立 `reviewer: subagent`）。

## Change map

- change_count: 3
- changes: probe-evidence-rule, defect-family-ledger, family-oracle-pilot
- why_this_many: 三件各自独立可验收——规则（docs/方法）、账本（tooling/流程）、pilot（测试资产）；
  F3/F4/F5/F6 的资产随各自 bug fix 落地，不另开 change。
- not_split_because: 三件共享同一个判断"家族是单位"；拆得更多会让账本的字段与 pilot 的指标脱节。
- landing_order: probe-evidence-rule → defect-family-ledger → family-oracle-pilot →
  按 pilot 指标决定 F3/F4/F5/F6。
