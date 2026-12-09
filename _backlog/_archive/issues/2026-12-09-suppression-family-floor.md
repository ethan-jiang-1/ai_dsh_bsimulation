---
status: 已结
opened: 2026-12-09
type: Task
review: agent
reviewed: 2026-12-09
reviewer: subagent:gate-reviewer
review_note: 随 gate-ledger-self-proof 落地并归档；AC 坐标见卡内 ## 落地关联；独立复核 subagent:gate-reviewer 判 PASS-WITH-NOTES（四条发现已修）
---

# Issue: Close the three suppression families the forbidden-shape gate still lets through

## 问题与期望结果

`checks/gates/static-shapes.ts` 的 `FORBIDDEN_SUPPRESSION` 只禁四类指令：
`@ts-ignore`、`@ts-expect-error`、`@ts-nocheck`、`eslint-disable`（三种形态）。于是另外三族仍然敞开：

- `oxlint-disable`（行内 lint 禁用，含 `-next-line` / `-line` / 文件级）
- `/* v8 ignore */`（覆盖率忽略）
- `/* jscpd:ignore-start */`（重复代码豁免）

全仓实测这三族目前都是 **0 处**——但这是"没人用"，不是"用不了"。一行注释就能把一条真实告警（甚至一个
文件的全部告警）永久静默，而 `pnpm verify` 全绿。

期望结果：这三族与已禁的四族同一待遇——出现即红。合法的例外一律走**数据**（`coverage-baseline.json` 里
的 `ignore.reason`、复杂度预算、豁免闭集），不走行内注释。

## 当前情况

- 禁绝面：`checks/gates/static-shapes.ts` 的 `FORBIDDEN_SUPPRESSION`，四族。
- 已覆盖的相邻防线：`options.reportUnusedDisableDirectives: "warn"`——它只拦**没被用到**的豁免；Agent 贴的
  那条恰好是"用得上"的，正好落在它的盲区里。
- 现状实测（2026-12-09）：`packages checks tools probes snapshots tests` 六个根下三族均 0 处
  （`@ts-expect-error` 唯一命中在 `tests/checks/gates/static-shapes.test.ts` 的断言字符串内）。
- `jscpd` 目前只在 `pnpm dup` 手动跑，不在 `GATE_LIST` 里——所以 `jscpd:ignore` 即使被禁，也先要有"谁在看"。

## 未决问题

1. **`v8 ignore` 的合法出口**：整体禁，还是要求"必须带 reason 且登记进 `coverage-baseline.json` 的
   `files[].ignore`"？后者已经具备承载能力（该字段今天就有 `reason` 与 `remove`），但需要一条解析器。
2. **`jscpd:ignore` 值不值得禁**：`pnpm dup` 不在门禁里，禁了只是纪律而非门禁；要不要顺手把 `dup` 拉进
   `GATE_LIST`（那会改变 verify 的耗时与通过面，属于另一个决策）。
3. **扫描范围**：`static-shapes` 今天扫哪些根？要确认 `tests/`、`probes/`、`snapshots/` 都在内——否则
   "六根 0 处"这个数字只是扫描面太窄的产物。

   **答案（落地时确认）**：只有 `packages/bizsim-pack/src` 与 `packages/bizsim-pack/client`。其余四根不扫，
   因为它们的探针 fixture 有意内嵌这些指令（本门禁自己的测试就是其中一例），扫进去等于造一台误报机器。
   因此本卡的"六根 0 处"应读作"产品与客户端根 0 处"，`checks/README.md` 已按此口径写明。

## 下一步

1. 定案未决 1–3；2. 落 `gate-ledger-self-proof` 的同一 change（0 change，carried_by）；
3. 与 BUG-709 一起 review（同一 seam：`gate`）。

## 方案与取舍

先查禁区与挂起条件：

- `openspec/rejected/repo.md` **R-052**（允许 0 测试或跳过的用例报绿）——**同向**，本卡是"别让注释让告警
  消失"，与 skip-is-red 同一种"不许安静地不判"。未命中。
- `openspec/rejected/repo.md` **R-053**（静默放松账本）——**同向**：本卡把行内注释型豁免赶回数据型豁免，
  正是 R-053 的 Instead 方向。未命中。
- `openspec/triggers.md`：无相关挂起项。

取舍：**不采用 DSH 的 diff 级抑制审计器**。那种方案的适用场景是"抑制已经散落上千处、只能先管增量"；
我们三族 0 处且禁得动，补三条正则 + 三条 fixture 比写一个审计器便宜一个数量级，而且禁绝比审计更难绕过
（没有"理由写得够长就放行"的后门）。

## 验收标准

- AC1: `FORBIDDEN_SUPPRESSION` 覆盖三族七形态：`// oxlint-disable`、`// oxlint-disable-next-line`、
  `// oxlint-disable-line`、`/* oxlint-disable */`（文件级）、`/* v8 ignore */`（含 `next` / `start—stop`）、
  `/* jscpd:ignore-start */`、`/* jscpd:ignore-stop */`。
- AC2: 每一族至少一条 fixture：在临时根写入一行探针，断言门禁返回 `ok === false`，错误信息带文件名与行号。
- AC3: 反向自证：在真实产品文件里临时加一行 `// oxlint-disable-next-line sonarjs/no-identical-functions`，
  `pnpm verify` 红；撤回后绿。
- AC4: 不得因新增禁止面而使现有产品与客户端根变红（落地时实测两处为 0；其余四根按 `## 未决问题 3` 显式排除）。
- AC5: 报错文案只给行为契约（"豁免请登记进账本"），不给可复制的消警模板——避免重演
  FAQ 里"报错建议教坏人"的假修。

## Change map

- change_count: 0
- changes: none
- carried_by: gate-ledger-self-proof
- why_this_many: 与 [BUG-709](../bugs/BUG-709-baseline-guard-never-compares-against-base.md) 同属
  "门禁的豁免必须显形"这一契约家族；三条正则与账本接线应一起 review，否则会出现"账本被钉住、注释仍可贴"
  的半截状态。
- not_split_because: 5 行正则 + 3 条 fixture，独立成 change 的提案成本高于改动本身。
- landing_order: 随 `gate-ledger-self-proof`，排在 BUG-709 接线之后。

## 落地关联

- change: `gate-ledger-self-proof` (archived 2026-12-09)
- AC1: `checks/gates/static-shapes.ts` 的 `FORBIDDEN_SUPPRESSION` 覆盖七形态
- AC2: `tests/checks/gates/static-shapes.test.ts` :: the shape gate rejects oxlint-disable, v8 ignore, and jscpd ignore directives
- AC3: 端到端复核（人工跑，已回滚）：`packages/bizsim-pack/src/lib/manual.ts` 写一行 `oxlint-disable-next-line` -> 门禁红并指名 `manual.ts:91`
- AC4: `pnpm verify` 的 `static-shapes` 门（产品与客户端两根实测 0 处；其余四根按 `## 未决问题 3` 显式排除）
- AC5: `checks/gates/static-shapes.ts` 的报错文案（只给「豁免进账本」契约，不给消警模板）
