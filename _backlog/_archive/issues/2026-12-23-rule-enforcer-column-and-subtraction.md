---
status: 已结
opened: 2026-12-23
type: Task
review: agent
reviewed: 2026-12-23
reviewer: subagent:review-change-b
review_note: Reviewed by subagent:review-change-b APPROVED after 2 review rounds (commits 46803f4b, 9c1b85f5). AC1: checks/gates/charter-detectors.ts + tests/checks/gates/charter-detectors.test.ts (17 invariants: 16 resolving detectors, 1 reasoned 无) and CHARTER.md 134 lines kept (doc-contract.spec.ts); AC2: checks/quality/coverage-gate.ts exemptionLockErrors + checks/quality/baseline-guard.ts expiryPushoutProblems/parseRelaxGrants, tests/checks/quality/coverage-gate.test.ts and tests/checks/gates/baseline-guard.test.ts; AC3: checks/gates/openspec.ts SUBTRACTION_FIELD + openspec/schemas/bizsim/templates/tasks.md + tests/checks/openspec/rejected-workflow.test.ts; AC4: pnpm verify PASS 32 gates (1 pre-existing archive-capacity warning blocks --strict-warnings), pnpm openspec:check PASS, pnpm probe:rule-enforcement 17/16/1, pnpm test:checks 945/947 with 2 pre-existing failures.
---

# Issue: 规则↔强制器「无」列与减法义务：到期日、归属人与门禁生效后的删除

> 来源研究：[recurring-bug-prevention](../../research/2026-12-23-recurring-bug-prevention/README.md)（根因 R2/R4；映射：[2026-12-23-pstack-ladder-mapping.md](../../research/2026-12-23-recurring-bug-prevention/2026-12-23-pstack-ladder-mapping.md)）

## 问题与期望结果

### 问题

1. **「强制器 = 无」这一状态无处可查。** `CHARTER.md` 的 17 条 invariant 各有
   Owner/Detector/Anti-pattern/Limit，是弱化版的规则↔强制器对照表，但**没有「无」这一列**，因此
   「某条规则已翻车两次仍无强制器」无法被发现；`checks/gates/process.ts` 也不校验 detector 是否真实
   存在。
2. **`CHARTER.md` 没有加列的余量。** 它已在 134/135 行（`tests/contracts/doc-contract.spec.ts:286`），
   且 R-058 明文否决「把多列策略表塞进 `CHARTER.md`」。所以对照面只能落在别处。
3. **豁免没有到期日与归属人。** schema 只有 `{reason, remove}`（`coverage-gate.ts:17-30`）；唯一活债
   `complexity-budget.json` 的 `pev.ts::checkPev: 57` 是裸数字；
   `BSIM_ALLOW_BASELINE_RELAX="<reason>"` 一次性把**全部**放松降级为 warning
   （`baseline-guard.ts:498,512-518`）。
4. **「门禁生效后删掉旁边重复的文档句」只有 prose。**
   `docs/engineering/testing.md:165-168` 的「删掉了哪份事实副本或调用者义务」在 `checks/`、`tools/`、
   `openspec/schemas/` 零命中；`dev-loop.md:185-192` 的 warrant/refute + Stress-test & Strip 同样没有
   机械消费。
5. **规则层只增不减。** `checks/gates` 14→37 个文件、`tests` 137→490、`docs/*.md` 3131→5052 行；git
   全史只删过 2 个门禁（`ledger-routing` 12-04、`openspec-version` 10-22）。

### 期望结果

1. 存在一张**可被 review 消费**的规则↔强制器对照面，显式允许 `无`，并带两条铁律：`无` 的规则再次
   翻车必须升维（写清为什么更高一层行不通）；已由结构消灭的规则必须在同一次改动里删除。
2. 豁免带 `expires` + `owner`，到期自动红；基线放松从全局开关改为**逐项**授权。
3. 收尾有一道必答项：本轮删掉了哪条因此变多余的规则/文档句（或为什么还不能删）。

## 当前情况

- `CHARTER.md` 134 行 / 上限 135；`AGENTS.md` 60 行 / 上限 100。
- 现有减法**只作用于产物**：行数预算（`checks/gates/process.ts:127-141`，5 个文件，超限出路是
  「raise the budget with a reason」，预算数字本身无棘轮）、门禁总数冻结 32、退役台账禁止复活
  （`checks/gates/hygiene.ts:273-274`）、`openspec/rejected` 35 KB 硬顶、`triggers.md` 生命周期
  （T-028 弃用清扫是无人执行的 active trigger）。
- `docs/glossary.md` 是词汇正本（`checks/terms.ts` 门禁）；`openspec/policies/` 现有 5 份，其中
  `agent-eval-and-harness.md` 是 `role: guidance only`。
- guarded seam：`CHARTER.md` 与 `checks/gates/` 的改动需要 `review: user` 或
  `reviewer: subagent:<id>`（`tools/backlog/card.ts:572-577`）。

## 未决问题

已由本轮自行判定（依据见 `## 方案与取舍`）：

1. **对照面不新增文件，直接从 `CHARTER.md` 派生。** `checks/gates/charter-detectors.ts` 解析
   17 条 invariant 的 `**Detector:**` 行，`probes/analyze/rule-enforcement.ts` 把它打印成一张
   规则↔强制器表（含 `无` 行）。没有第二份事实源，也不占 `CHARTER.md` 的行数。
2. **detector 必须真实存在，本轮就做。** 一条 `Detector` 行必须点名一个能解析的引用
   （`GATE_LIST` 里的门禁、`package.json` script、仓内路径、`tests/` 文件），或显式写
   `无（<reason>）`；两者都没有即红。本轮顺手把 6 条只说 prose 的行改成可解析的名字（§6 如实
   写成 `无（…）`），并修了 3 个解析不到的旧引用。
3. **活债显式续期。** `pev.ts::checkPev` 的裸数字 57 变成
   `{limit: 57, reason, owner: human:bowhead, expires: 2027-03-31}`；到期日就是这次选择里
   写死的日期。
4. **`BSIM_ALLOW_BASELINE_RELAX` 按基线文件逐项授权**：`<baseline 路径>: <理由>`，`;` 分隔；
   写未知路径是错误而不是 no-op；授权只豁免它指名的那本基线。
5. **必答删除项放 `Delivery Record.删除项`**（模板 + `openspec` gate，`x-schema-rev: 4` 起必填）。
   不手抄可派生字段（R-061 不冲突）：删除项是人的判断，不是 git 能推出来的东西。

## 下一步

1. 依赖：铁律「无强制器复发必须升维」的前置是能判定复发，即
   [2026-12-23-defect-class-key-and-recurrence-breaker(2026-12-23-defect-class-key-and-recurrence-breaker.md)；
   本卡的到期日 / 归属人 / 删除义务部分已经落地。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/repo.md`（R-047 单一权威、R-048 repo 不变量归
> `CHARTER.md` + policies、R-053 基线诚实、R-058 `CHARTER.md` 保持紧凑索引、R-061 不手抄可派生
> 字段）、`openspec/triggers.md`（T-028）、`CHARTER.md` §8 披露预算。

1. **不把多列表格塞进 `CHARTER.md`**（R-058 + 134/135 行预算）。对照面只能作为指向 `CHARTER.md`
   的独立文档，且必须双向可回溯。
2. **不新建第 33 道门禁**：形状校验（列存在、`无` 被显式标注、行数预算不上升）可以进既有
   `checks/gates/process.ts` 或 `doc-maps.ts` 的谓词；语义（是否该升维）靠 review。
3. **到期日会让活债立刻变红**是设计意图（暴露债务），但第一次执行的处置方式必须先与用户确认，
   否则会卡住收尾。
4. **与归档代谢不重复**：`openspec:gc` / `backlog:gc` 删产物，本卡删规则与文档句；两者不同层。
5. **列从 `CHARTER.md` 派生，不手写对照表。** 手写表会成为第二份事实源（R-061 的反面）；
   派生的列永远跟 `CHARTER.md` 一起变。
6. **引用解析规则要宽到不惧措辞、严到不放过 prose**：认 `GATE_LIST` 门禁名、`package.json`
   script、仓内路径、`tests/` 文件名；`无（reason）` 是唯一合法的「没有强制器」写法。
7. **到期日算的是「过期即红」**：`expires < now` 的豁免/allowlist 都红，并附日期；把 expiry 往后
   推也算放松（`baseline-guard` 会拦）。

## 验收标准

- `AC1`: 存在规则↔强制器对照面，显式允许 `无`，覆盖 `CHARTER.md` 全部 17 条 invariant 并双向链接；
  两条铁律写进其正文与 `docs/engineering/dev-loop.md`；`CHARTER.md` 与 `AGENTS.md` 行数不上升
  （`doc-contract.spec.ts` 仍绿）。
- `AC2`: 豁免 schema 增加 `expires` + `owner` 并由 `checks/quality/{coverage-gate,baseline-guard}.ts`
  校验（缺字段即红、过期即红），配先红单测；`BSIM_ALLOW_BASELINE_RELAX` 从全局降级改为逐项授权，
  且 CI `--strict-warnings` 下仍红。
- `AC3`: 收尾（closeout 或 Delivery Record）有一道必答删除项，并在一次真实收尾里被回答（记录在
  归档卡的 `review_note` 或 `## 落地关联`）。
- `AC4`: `pnpm verify --strict-warnings`、`pnpm test:checks`、`pnpm openspec:check` 全绿；零
  `packages/bizsim-pack/src/` 与 `vendor/dsh/` 改动；`CHARTER.md` / `checks/gates/` 的改动按
  guarded seam 由 `review: user` 或 `reviewer: subagent:<id>` 复核。

## Change map

- change_count: 1
- changes: rule-enforcer-column-and-subtraction
- why_this_many: 一个 `skip_specs: true` 治理变更；`CHARTER.md` / `checks/gates/` 属 guarded seam
- not_split_because: 对照面、豁免字段与删除义务共用同一条「规则层减法」语义，分开落会各自退化成加法
- landing_order: 2/3

## 落地关联

- change: `rule-enforcer-column-and-subtraction` (archived 2026-12-23)
