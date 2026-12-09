---
status: 已结
opened: 2026-12-09
type: Task
review: agent
reviewed: 2026-12-09
reviewer: subagent:gate-reviewer
review_note: 随 gate-ledger-self-proof 落地并归档；AC 坐标见卡内 ## 落地关联；独立复核 subagent:gate-reviewer 判 PASS-WITH-NOTES（四条发现已修）
---

# Issue: Fingerprint the Oxlint rule set so a silent severity downgrade cannot pass

## 问题与期望结果

`.oxlintrc.json` 是这个仓的"规则宪法"：6 个 override、101 条显式规则（92 条 `error`、9 条 `off`），
`categories.correctness` 整体关闭，只认显式清单。但今天**没有任何东西钉住它**——把任一条 `error` 改成
`warn` 或 `off`，`pnpm lint` 与 `lint` 门都只会更绿，行为检查悄悄变弱，没人会红。

期望结果：规则集的严重度分布成为一条棘轮。任何增删或降级，要么让 `pnpm test` 变红并打印差异键，
要么必须同时改指纹常量（连同卡片/change 里写明理由），二者之一。

## 当前情况

- 配置：`.oxlintrc.json`，`typeAware: true`，`options.reportUnusedDisableDirectives: "warn"`；
  6 个 override 的规则条目数分别是 69 / 6 / 6 / 2 / 8 / 10。
- 执行：`lint` 门与 `pnpm lint` 共用 `checks/verify/run-oxlint.ts`（命令与门禁不可能分叉，这点是好的）。
- 现状缺口：门禁只证明"现有代码过得了现有规则"，不证明"规则本身没被调松"。`reportUnusedDisableDirectives`
  拦的是"没用上的豁免"，与规则降级无关。
- 仓内已有同类做法可抄：`checks/quality/baseline-guard.ts` 的账本棘轮、`checks/test/suite-census.json`
  的用例数棘轮——本卡要加的是"规则集达尔文"。

## 未决问题

1. **指纹覆盖面**：只钉"规则键 → 严重度"，还是连 `ignorePatterns`、`plugins`、`typeAware` 一起钉？
   后者更严，但 `ignorePatterns` 变化常常合法（新增生成目录），误伤概率高。
2. **口径**：按 override 分别钉，还是把 6 个 override 合并成一个规范串？分开钉能打印出"哪个 override 的
   哪条规则变了"，合并钉只能报"整个配置变了"。
3. **升级通道**：改指纹常量是否必须同时改 `docs/engineering/testing.md` 里的一行说明，否则下一次同样
   静默降级会以"更新常量"的方式合法化？（DSH 的做法是只改常量，靠 review 看住。）

## 下一步

1. 定案 `## 未决问题` 的 1–3；
2. 在本卡写 `## Change map`（已决定：0 change，carried_by `gate-ledger-self-proof`）；
3. 落地顺序：先合并进 `gate-ledger-self-proof`，与该 change 的另外三项一起 review（一个 seam：`gate`）。

## 方案与取舍

先查禁区与挂起条件：

- `openspec/rejected/repo.md` **R-048**（把 repo linter、内部符号名写进 `openspec/specs/`）——**命中**。
  因此本卡不新增 capability、不写 delta spec，指纹常量住在 `tests/` 的 policy 面，change 用
  `skip_specs: true`。
- `openspec/rejected/repo.md` **R-057**（在对抗测试里硬编码命令/门禁数组）——**未命中**：本卡的清单是
  "规则键"，从 `.oxlintrc.json` 现读，不复制可执行内容。
- `openspec/triggers.md`：无与本卡相关的挂起决策（T-028 是 spec 巡检，不是规则集）。

取舍：**只钉最小指纹**——每个 override 取"排序后的 `规则名: 0|1|2`，过滤 `off`"再哈希，不对整份 JSON
做全文件哈希。全哈希会把注释、键序、`$schema` 之类的格式变化也算成违规，误伤大且推理难。
这与 R-030"不做大爆炸式严格化"的同一种节制一致：一次加一条可解释的约束。

## 验收标准

- AC1: 新增一条 policy test：对 `.oxlintrc.json` 的每个 override 计算上述规范化指纹（SHA-256），
  与常量比较；任一不一致则失败，并打印"override → 变化的规则键与新旧等级"。
- AC2: 同一测试断言每个 override 的规则条目数（69/6/6/2/8/10），规则增删同样变红。
- AC3: 反向自证：把 `no-unsafe-assignment` 由 `error` 改 `warn`，该测试变红；撤回后绿
  （`prove-red` 或临时改动+回滚，证据写进 change 的 tasks）。
- AC4: `pnpm test:checks` 全绿；新增套件登记进 `checks/test/suite-census.json`（`pnpm test:census`）。
- AC5: 不改变 `pnpm lint` / `lint` 门的现有通过面——指纹测试只读配置，不跑 lint。

## Change map

- change_count: 0
- changes: none
- carried_by: gate-ledger-self-proof
- why_this_many: 与 [BUG-709](../bugs/BUG-709-baseline-guard-never-compares-against-base.md) 同属一个契约家族
  ——"门禁依赖的账本不得由被裁决方单独放宽"——由一个 `seam: gate` 的 tooling change 一次落地、一次 review。
- not_split_because: 拆成独立 change 会让同一份 `checks/` 面在短期内被审三次，而收益只是把 40 行拆小。
- landing_order: 随 `gate-ledger-self-proof` 一起（BUG-709 的接线是地基，本卡排在其后）。

## 落地关联

- change: `gate-ledger-self-proof` (archived 2026-12-09)
- AC1: `checks/quality/lint-ruleset.baseline.json` + `tests/checks/gates/lint-ruleset.test.ts` :: the Oxlint rule set matches the tracked severity ledger
- AC2: `tests/checks/gates/lint-ruleset.test.ts` :: `overrideRuleCounts` 断言 `[69, 6, 6, 2, 8, 10]`
- AC3: `pnpm exec vitest run --config vitest.config.ts tests/checks/gates/lint-ruleset.test.ts`（override[0] 增 `no-unsafe-assignment: warn` 时红，已回滚）
- AC4: `checks/test/suite-census.json` 279 套件；`pnpm test:checks` 85 文件 / 702 用例全绿
- AC5: 该测试只读 `.oxlintrc.json`，`pnpm lint` 的通过面零改动
