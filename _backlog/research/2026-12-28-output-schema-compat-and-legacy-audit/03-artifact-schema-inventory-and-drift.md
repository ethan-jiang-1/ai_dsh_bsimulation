---
topic: 2026-12-28-output-schema-compat-and-legacy-audit
intent: 盘点全部 27+ 落盘 JSON/JSONL/Host 文件与 23 类 Markdown 产物的版本现状、18 处散落历史别名与 14 项生产↔校验↔消费漂移
---

# 全量落盘产物 Schema 清单与生产↔校验↔消费漂移底账

> 说明：本文件源码路径除特别标注外，均相对于 `packages/bizsim-pack/`。

---

## 1. 8 种互相割裂的版本字段命名约定

当前全仓**不存在**任何统一的输出 Schema 注册表（`package.json` 与 `packages/bizsim-pack/package.json` 零 JSON Schema / Zod / TypeBox / Ajv 依赖）。落盘文件同时存在 **8 种版本字段约定**：

1. **`run_schema_version: 14` + `basis_digest_version: 2` + `simulation.method_version: 1`**（整数）— `<run>/state.json`
2. **`schema: 1`**（整数）— `BP.source.json`、`manifest.json`、`sources.json`、`research/{plan,results}.json`、`ANSWERS.json`、`present.jsonl`、`asks.jsonl`、`session-summary.json`、`migration.json`、`.bizsim.json`、`.archive/<name>.json`、`.archive/_audit.jsonl`、tar `manifest.json`、`view-sessions/*.json`、`reset-sessions/*.json`
3. **`schema: 1 | 2`**（整数）— `$DSH_HOME/bizsim/setup.json`
4. **`schema: "decision-brief/1"`**（命名空间字符串）— `<run>/assessment/DECISION.json`
5. **`schema: "bizsim-timeseries/1"`**（命名空间字符串）— `<run>/scenarios/timeseries.json`
6. **`v: 1`**（独创单字母键名）— `<ws>/runs/_run-settings.json`
7. **`schema_version: 1`**（**仅 `specimens/cafe-payback` 独有，代码既不写也不校**）— `specimens/cafe-payback/basis/basis.json:2`、`specimens/cafe-payback/scenarios/model.json:2`
8. **完全无版本字段** — `basis/basis.json`、`scenarios/model.json`、`panel/verdicts/*.json`、`logs/present.invalidated.json`、`logs/asks.invalidated.json`、`$DSH_HOME/logs/bizsim-host.jsonl`、以及全部 Markdown 产物（隐式依赖 `state.json#run_schema_version` / `RUN_RECORD.md`）

*（对比 HTTP 在线投影 DTO：`bizsim-process/1` 在 `src/cockpit/process.ts:41`、`bizsim-studio/1` 在 `src/cockpit/studio.ts:127`。）*

---

## 2. 全量落盘 JSON / JSONL / Tar / Host 文件 Schema 清单（27 项）

| # | 落盘路径 | Owner | 版本字段与现值 | 写入器是否写版本 | 读取器是否校版本 | 权威 / 派生 |
|---|---|---|---|---|---|---|
| 1 | `<run>/state.json` | `bsim` | `run_schema_version: 14`, `basis_digest_version: 2`, `simulation.method_version: 1` | 是（`state.ts:334-336`） | 部分（缺上限；`simulation` 仅 `v>=12`） | 权威 |
| 2 | `<run>/input/BP.source.json` | `bsim init` | `schema: 1` | 是（`init.ts:132-137`） | 是（`gates/structure.ts:238`） | 权威 |
| 3 | `<run>/input/materials/manifest.json`（及 `_inbox-*/manifest.json`） | `bsim ingest` | `schema: 1` | 是（`ingest.ts:804`） | **否**（`shared/ingest-contract.ts:294-330` 从不校 `schema`） | 权威 |
| 4 | `<run>/basis/basis.json` | Lead agent | **无**（样本写 `schema_version: 1`） | 无程序写入器 | **否**（`gates/basis.ts:170-217`） | 权威 |
| 5 | `<run>/basis/sources.json` | Lead / `basis` / `research` | `schema: 1` | 是（`basis-render.ts:421`, `research.ts:327`） | 分裂（`gates/sources.ts:135` 校；`research.ts:321`、`egress.ts:1224` 不校） | 权威 |
| 6 | `<run>/scenarios/model.json` | Lead + `bsim calc` | **无**（样本写 `schema_version: 1`） | 否（`methods/what-if.ts:612` 原地改） | **否**（`what-if.ts:552`） | 输入权威 + 输出派生 |
| 7 | `<run>/scenarios/timeseries.json` | Lead + `bsim calc` | `schema: "bizsim-timeseries/1"` | agent 写 / `calc` 原地改 | 是（`shared/methods/multi-period-cashflow.ts:471-474`） | 输入权威 + 输出派生 |
| 8 | `<run>/panel/verdicts/<lens>.json` | Panelist | **无** | 无（靠模板） | **否**（`gates/panel.ts:346-389`） | 权威 |
| 9 | `<run>/assessment/DECISION.json` | Lead + `bsim brief` | `schema: "decision-brief/1"` | 模板/保留 | 分裂（`brief-core.ts:588` 校；`syncBriefFacts` 不校） | 权威（`brief_digest` 派生） |
| 10 | `<run>/research/plan.json` | `bsim research` | `schema: 1` | 是（`research.ts:154`） | 分裂（`validatePlan:199` 校；`readPlan:116` 默填 `1`；`egress.ts:1272` 不校） | 权威 |
| 11 | `<run>/research/results.json` | `bsim research` | `schema: 1` | 是（`research.ts:261,279`） | **否**（`readResults:264` 默填 `1`） | 权威 |
| 12 | `<run>/human/ANSWERS.json` | 人类 / 操作员 | `schema: 1` | 操作员 | 是（`hitl/answers.ts:23`） | 权威 |
| 13 | `<run>/logs/present.jsonl` | Host hook | `schema: 1`（逐行） | 是（`present-receipt.ts:10,83`） | 是（`present-receipt.ts:232`、`projection-enrichment.ts:198`） | 权威回执 |
| 14 | `<run>/logs/present.invalidated.json` | `bsim rerun` | **无** | 否（`present-receipt.ts:189`） | **否** | 权威水位线 |
| 15 | `<run>/logs/asks.jsonl` | Host hook | `schema: 1`（逐行） | 是（`ask-receipt.ts:18,207`） | 是（`ask-receipt.ts:231`） | 权威回执 |
| 16 | `<run>/logs/asks.invalidated.json` | `bsim rerun` | **无** | 否（`ask-receipt.ts:292-298`） | **否** | 权威水位线 |
| 17 | `<run>/logs/session-summary.json` | `advance --to closed` | `schema: 1` | 是（`trace.ts:769-784`） | 是（`trace.ts:793`） | 派生冻结 |
| 18 | `<run>/logs/migration.json` | `adopt` / `migrate-case` | `schema: 1`（**两套字段**：`adopted_at` vs `migrated_at`） | 是（`case-adopt.ts:36-40`, `migrate.ts:103-107`） | **否**（`publish.ts:62-84` 不校） | 权威审计 |
| 19 | `<ws>/runs/.bizsim.json` | `bsim init` | `schema: 1` | 是（`case-create.ts:91-95`） | **从不解析**（`workspace.ts:43,337` 只查存在） | 权威标记 |
| 20 | `<ws>/runs/_run-settings.json` | Cockpit POST | **`v: 1`** | 是（`run-settings.ts:105,332`） | **不对称**：写校 `v===1`（L157），读忽略并覆写为 `1`（L175-190） | 权威配置 |
| 21 | `<ws>/runs/.archive/<name>.json` | `bsim archive` | `schema: 1` | 是（`case-archive.ts:18,89-94`） | **否** | 权威旁车 |
| 22 | `<ws>/runs/.archive/_audit.jsonl` | `bsim purge` | `schema: 1`（逐行） | 是（`case-archive.ts:212-217`） | 只写 | 权威审计 |
| 23 | `<case>.tar` → `manifest.json` | `bsim export` | `schema: 1`, `kind: "bizsim-case"` | 是（`case-export.ts:20,141-162`） | 是（`case-export.ts:69-125`） | 权威导出清单 |
| 24 | `$DSH_HOME/bizsim/setup.json` | `bsim setup` | `schema: 1 | 2` | 恒写 `2`（`commands/env.ts`） | 是（`setup-record.ts:241-260`） | 权威注册表 |
| 25 | `$DSH_HOME/logs/view-sessions/<sid>.json` | Host | `schema: 1` | 是（`host/workspace.ts:425`） | **从不解析**（只 `lstatSync`） | 权威宿主机态 |
| 26 | `$DSH_HOME/logs/reset-sessions/<sid>.json` | Host | `schema: 1` | 是（`host/workspace.ts:468`） | **从不解析**（只 `lstatOrNull`） | 权威宿主机态 |
| 27 | `$DSH_HOME/logs/bizsim-host.jsonl` (+`.1`) | Host trace | **无** | 否（`host/trace-log.ts:340-369`） | 无 | 派生日志 |

*（另含 `$DSH_HOME/profiles/<p>/cordis.patch.yml`、`<ws>/runs/.gitignore`、及 `.bsim.lock` / `.bsim.lock.reclaim` / `_run-settings.lock` / `.new-<slug>.claim` / `.setup.lock` 瞬态锁文件。）*

---

## 3. 全量落盘 Markdown 与可执行文件清单（23 项，均无独立版本号）

| # | 落盘路径 | Owner | 权威 / 派生 | 说明与主要读取门禁 |
|---|---|---|---|---|
| 1 | `<run>/RUN_RECORD.md` | `bsim init`（写一次） | 权威 | `gates/record.ts`；`state.ts:171-183` 回退读 `run_schema_version` |
| 2 | `<run>/RUN.md` | `bsim init` + H0 | 权威（`## Decision question`） | `navigation.ts`、`run-question.ts`、`gates/frame.ts`、`gates/structure.ts` |
| 3 | `<run>/CURRENT.md` | `bsim` 独写 | **派生** | `state.ts:615` `deriveCompass`；`gates/structure.ts:160-225` |
| 4 | `<run>/TRACE.md` | `bsim trace --write` | **派生** | `trace.ts:732`（非门禁输入） |
| 5 | `<run>/input/BP.md` | `bsim init` | 权威（冻结 sha256） | `gates/structure.ts`、`gates/sources.ts` (`SRC-1`) |
| 6 | `<run>/frame/GOAL.md` | Lead (H0) | 权威 | `gates/frame.ts`、`posture.ts`、`egress.ts:1244`、`gates/basis.ts:53` |
| 7 | `<run>/basis/BASIS.md` | Lead / `basis` / `research` | 双视图 | 与 `basis.json`/`sources.json` 配对；`## Readiness Summary` 与 `## Coverage` 仅 MD |
| 8 | `<run>/scenarios/SCENARIOS.md` | Lead + `bsim calc --project` | 双视图 | `## Driver Tree`、`trigger`/`human_owner` 仅 MD |
| 9 | `<run>/work/<lens>.md` & `red-team.md` | Analyst / Critic | 权威 | `gates/trace.ts:144-160`（v14+ 查结构与 `B-*`） |
| 10 | `<run>/research/RESEARCH_PLAN.md` | `bsim research` | **派生** | 由 `plan.json` 渲染，非门禁 |
| 11 | `<run>/research/RESULTS.md` | `bsim research` | **派生** | 由 `results.json` 渲染，非门禁 |
| 12 | `<run>/panel/RUBRIC.md` | Lead | 权威 | `gates/panel.ts` |
| 13 | `<run>/panel/brief.md` | Lead / `bsim panel brief` | 权威/投影 | `gates/panel.ts:95-117`（v14+ 反锚定） |
| 14 | `<run>/panel/PANEL.md` | Lead / `bsim panel tally` | 权威/投影 | `gates/panel.ts`（共识/分歧一致性正则） |
| 15 | `<run>/assessment/ASSESSMENT.md` | Lead + `brief --write` | 混合 | 正文权威 + `<!-- bizsim:brief:start/end -->` 派生 |
| 16 | `<run>/assessment/DECISIONS.md` | Lead | 权威 | `D-*` 注册表（**无独立模板文件！**）；`gates/assessment.ts`、`gates/final.ts`、`brief-readiness.ts` |
| 17 | `<run>/candidates/<id>/PLAN.md` | Lead | 权威 | `gates/plan.ts`、`planDigest`、`gates/pev.ts` |
| 18 | `<run>/pev/a/iter-<n>/{PLAN,EXECUTE,VALIDATE,DISPOSITION}.md` | Lead / Validator | 权威 | `gates/pev.ts`、`brief-crosscheck.ts`、`projection.ts`、`process.ts` |
| 19 | `<run>/candidates/<id>/pev/c/iter-<n>/{PLAN,EXECUTE,VALIDATE,DISPOSITION}.md` | Lead / Validator | 权威 | 同上（模板与 PEV-A 已发生漂移，见 §5） |
| 20 | `<run>/deliverables/FINAL.md` | Lead + `brief --write` | 混合 | 正文权威 + brief 区域/同步表派生 |
| 21 | `<run>/decisions/DECISIONS.md` | `bsim decide` 独写 | 权威（追加） | `decisions.ts:94-142`、各门禁、`research.ts:178` |
| 22 | `<run>/human/FEEDBACK.md` | `bsim feedback`/`block` | 权威（追加） | `ledger.ts:598-639`、`egress.ts:1387` |
| 23 | `<run>/logs/checks.md`、`journal.md`、`history/iter-<n>/**`、手册快照、`bin/bsim*`、`<ws>/runs/INDEX.md` | `bsim` | 混合（`INDEX.md` 派生） | `process.ts`、`iteration-diff.ts`、`manual.ts`、`runs.ts:238` |

---

## 4. 散落全仓的 18 处历史别名与隐式兜底

1. **`panel/verdicts/*.json` `must_answer` vs `must_answer_questions`**：`gates/panel.ts:12,339-343`、`panel-render.ts:242,272`、`brief-crosscheck.ts:360` 兼容双名；**`cockpit/studio.ts:493` 只读 `must_answer` 静默丢弃 `must_answer_questions`**。
2. **`panel/verdicts/*.json` `confidence` 数字 vs 字符串**：`gates/panel.ts:355-359` 强限数字 `1..5`，`lib/pack.ts:130-131` 与 `executive-brief-export.ts:699` 兜底接字符串。
3. **`DECISION.json` `against.dissent[].claim` vs `dissent` 与 `what_would_resolve` vs `resolved_by`**：`brief-core.ts:696-702` 只折叠 `dissent → claim`，不折叠 `resolved_by`；`brief-readiness.ts:171`、`brief-render.ts:170`、`executive-brief-export.ts:618` 与 `cafe-payback` 存在 **4 种冲突语义**（见 §5）。
4. **`DECISION.json` `against.red_team[].criterion` → `failure_mode`/`kill_criterion`**（`brief-core.ts:373-374,703-708`、`brief-render.ts:174-175`）；导出器仅读归一化后的 `failure_mode`/`kill_criterion`。
5. **`DECISION.json` `ask.recommended`**：允许标签字符串、整数下标 `0..n-1`、或 `undefined`/`null`/`""`（`brief-core.ts:446-462,635-639`），`executive-brief-export.ts:599-605` 重复实现了一份下标查找；`rawRecommended === ""` 时 `brief-core.ts:623` 保留 `""` 而非 `null`，导致 `brief-render.ts:220` 渲染空白 `Recommended: `。
6. **`DECISION.json` `change[]` 多重别名**：`current` vs `baseline`、`source` vs `refs` vs `reason`；**`lib/pack.ts:221` 把任意非空字符串 `not_computed`（甚至 `"false"`！）判为 true**，而 `brief-core.ts:346`/`brief-crosscheck.ts:318` 严格判 `=== true`；`brief-crosscheck.ts:282,288` 对 `ending_cash` 默认 `cf.ending_cash.v1`、`strategy_id → scenario_id → 'base'`。
7. **`state.json#basis_digest_version` 缺失 → `1`**（`digest.ts:81`）。
8. **`state.json#language` 缺失 → `'zh'`**（`state.ts:244-248`）。
9. **`state.json#simulation` 缺失 → `{ method: 'what-if', method_version: 1 }`**（`state.ts:261-266`）。
10. **`state.json#run_schema_version` 缺失 → `RUN_RECORD.md` 回退或 `0`**（两套工具不一致，见 `02-gates-protocol-and-silent-breaks.md` §2.1）。
11. **`agent_pack` camelCase vs `pack_accept`/`RUN_RECORD.md` snake_case**：`behaviorDigest`/`assetsDigest` vs `behavior_digest`/`assets_digest`；`PackAcceptRecord` 并存 `accepted_at`/`at`（仅写 `at`）；`pack-id.ts:207-237` 对 pre-split `v10` 回退至 `digest`。
12. **跨版本门控截止点散落在 10+ 个文件**：`v3`/`v4`/`v5`/`v6`/`v9`/`v10`/`v12`/`v13`/`v14` 硬编码散在各模块 `if` 分支里。
13. **`$DSH_HOME/bizsim/setup.json` `schema: 1 → 2`**：读兼容 1 和 2，下次写入静默升为 2（`setup-record.ts:241-260`）。
14. **`<ws>/runs/_run-settings.json` 静默降级**：未知枚举或空 `custom` 静默降级为 `auto`，且读路径忽略 `v`（`run-settings.ts:175-190`）。
15. **`research/{plan,results}.json` 静默默认 `schema: 1`**（`research.ts:116,264`）。
16. **Session Log 历史事件与呈现文件形状**：`workspace-root/change` vs `working-directory/change`（`session-log.ts:23-25`）；`turn/failed`/`turn/aborted` vs `turn/end`（`session-log.ts:742-772`）；`deliverables/presented` `files[]` 字符串 vs `{ path }`（`publish.ts:103,119`）。
17. **历史目录双扫**：根 `pev/c` vs `candidates/<id>/pev/c`（`pack.ts:163`, `projection.ts:440`, `executive-brief-export.ts:716`）；`reruns/` vs `history/`（`projection-enrichment.ts:242`）。
18. **Markdown 标题与列名别名表**：`DISPOSITION.md`（`Disposition` vs `Finding Dispositions`）；`pev/*/PLAN.md`（`check`/`what it checks`、`required evidence`/`evidence`、`pass condition`/`pass/fail criterion`）；`VALIDATE.md ## Findings`（`finding_id`/`id`、`description`/`required_action`/`basis_refs`）；`decisions/DECISIONS.md`（`node`/`phase`、`candidate_id`/`candidate`）；`assessment/DECISIONS.md`（`claim / judgment`/`claim`、缺 `status` 列回退第 6 列）；`SCENARIOS.md`（`formula`/`formula / relation`、`label`/`name`/`title`/`指标` 等 8 别名、`delta`/`关键差异`/`差异`/`vs_base`）；`BASIS.md`/`basis.json`（`label`/`title`/`claim`/`assumption`/`summary`/`description`、`time_scope`/`scope`）。

> 核实澄清：经全量 grep `src/` 与 `scripts/`，代码**并不**接受 `scenarios/model.json#scenarios[]` 为字符串数组（`shared/what-if.ts:742` 明确报错 `scenarios[i] must be an object`）；`v11` 真实存量案例里写 `["base","upside","downside"]` 只是旧期 Agent 的自由写法，因 `v11` 无 `scenarios[]` 门禁且 `derived: []` 而长期未被拦截。

---

## 5. 14 项生产（模板/Skill/样本）↔ 校验（门禁）↔ 消费（UI/导出）真实漂移

1. **`panel/verdicts/*.json`**：模板/Skill/hint 全写 `must_answer` 和 `dissent_note`；`gates/panel.ts:12` 未收录/未校验 `dissent_note`，却注释称 `must_answer_questions` 是规范名；`cockpit/studio.ts:493` **丢弃 `must_answer_questions`**；`cafe-payback` 仅 `cfo.json` 带 `dissent_note`。
2. **`DECISION.json#against.dissent[].resolved_by` 四向撕裂**：模板（`DECISION.template.json:53-58`）、`synthesize/SKILL.md:32`、`syncBriefFacts`（`brief-crosscheck.ts:666`）**只写 `what_would_resolve` 从不写 `resolved_by`**；`brief-readiness.ts:171` 却检查 `!text(item.resolved_by)`，导致**严格按模板写的任何有异议简报永远无法达到 `ready`**（恒为 `ready_with_gaps`）；`brief-render.ts:170` 与 `brief.tsx:633-634` 把它当 `what_would_resolve` 兜底；`executive-brief-export.ts:618` 忽略它；`cafe-payback/assessment/DECISION.json:58` 却填入角色名 `"CFO"`！
3. **`multi-period-cashflow/SKILL.md:10-15`**：漏列 `v13+` 必选的 `computed.summary.payback_kind`，且推荐命令漏写 `--project`。
4. **`scenarios/model.json#drivers[]` 与 `schema_version`**：`cafe-payback` 写了两者；`simulate/SKILL.md:11` 与 `bsim check --gate scenario` **都不管 `drivers[]`**，`validateDeclaredDrivers`（`what-if.ts:747-799`）只在 Cockpit Studio 读取时执行——非法 `drivers[]` 能过门禁却在 UI 报错。
5. **`basis/basis.json` & `BASIS.md`**：`cafe-payback` 写了未定义的 `schema_version: 1`、`label`、`confidence`，且 `BASIS.md:5` 把 `route_or_revisit` 与 `frame_ref` 两列顺序写反；`basis-render.ts:21-35` 投 13 列（含 `confidence`），`gates/basis.ts:12-21,29` 只校 12 列（不校 `confidence`/`label`/`schema_version`）。
6. **`basis/sources.json` & `BASIS.md ## Sources`**：`basis-render.ts:266` 产 **7 列**，而 `research.ts:342` 与 `cafe-payback` 产 **8 列（含 `note`）**；`gates/sources.ts:47,207` 只校 7 列。
7. **PEV-A vs PEV-C 模板全面分叉**：`pev/a/PLAN.template.md` 与 `candidates/PEV-C/PLAN.template.md` 列名不同且后者撞 `H-001` ID；**`candidates/PEV-C/VALIDATE.template.md:7` 硬编码已淘汰旧路径 `pev/c/iter-<n>/PLAN.md`，且 L9 漏写 `human_review_required`**；`process.ts:242-246` 查找 `## Findings` 的 `description` 列，但两份模板与 `pev-validate/SKILL.md` 都没有该列；`DISPOSITION.template.md` 分为 `## Disposition`（4 列）和 `## Finding Dispositions`（5 列）。
8. **`panel/brief.md`**：`cafe-payback` 使用与 `panel/brief.template.md` / `panel-render.ts:31` 完全不同的一套标签，仅因 `gates/panel.ts:95-117` 宽松正则放过。
9. **`FINAL.md ## Scenario table`**：`scenario-render.ts:436-465` 写入 2 列（`scenario | outputs`），`cafe-payback` 是 4 列（`scenario | outputs | delta | trigger`），`FINAL.template.md:18` 留空无说明。
10. **`SCENARIOS.md ## Scenario Matrix`**：`studio-helpers.ts:116` 不要求 `outputs`、`what-if.ts:422` 仅在 `model.scenarios` 非空时要求、`scenario-render.ts` 拒绝缺失、`studio.ts:390-407` 拼凑非保留列兜底。
11. **`owner` / `reviewer` 口径撕裂**：命令文档写 `--owner human|operator`，`ledger.ts:456` 落盘为 `user`，`cafe-payback/decisions/DECISIONS.md:5-8` 手写了 `human:founder`，而 `gates/assessment.ts:138` 要求 `human:<name>` 或 `DEC-*`（拒 `user`/`operator`）。
12. **`journal.md` 写权限文档矛盾**：`scaffold/templates/run/journal.md:3` 称 `"Lead and bsim only"`，而 `reference/OWNERS.md:21` 与 `hitl/egress.ts` 禁止 Lead 直接写入。
13. **`DECISION.json` 未校验/未对齐字段与幻影枚举**：`ask.options[].protocol_option` 模板硬编码 H1 选项而 `brief-core.ts:442` 不校 `DECISION_OPTIONS`；`gaps[].why` 存在样本与 `contracts.ts` 中但模板/校验/渲染均忽略；`instrument.panel.verdicts` 只靠 spread 存活；`syncBriefFacts` 写数字型 `current`/`effect` 而 `cafe-payback` 存字符串；`executive-brief-export.ts:278-281,537` 含 7 个幻影枚举（`stop_and_verify`/`hold`/`partially_reversible`/`conditional_support`/`split`/`abstain`/`pass_with_conditions`）。
14. **死字段、样本自相矛盾与 `gate-hints.ts` 失真**：`state.json#subagents` 无写入器；**`cafe-payback/state.json` 缺 `basis_digest_version`（导致回退 v1 位置哈希）且 `active_decision: "D-001"`（填了判断 ID 而非 `DEC-*`）**；`gate-hints.ts`（L54,95,180,198,204,223,238）把无关枚举混拼进同一 `allowed_values` 数组，漏列 `v13` `value|unit|time_scope`/`frame_ref`/`## Coverage`/`--project`/PEV-C 路径；**`scaffold/templates/run/` 缺失 9 类受门禁产物的模板**（`BASIS.md`、`basis.json`、`sources.json`、`SCENARIOS.md`、`model.json`、`timeseries.json`、`assessment/DECISIONS.md`、`panel/RUBRIC.md`、`research/plan.json`），呼应 `T-034`。

---

## 6. 9 大核心产物的多路重复手写（为何无法靠自觉防漂移）

| 产物 | 重复维护面数 | 分散位置 |
|---|---|---|
| `assessment/DECISION.json` | **7 路** | `contracts.ts`、`brief-core.ts`（校验+归一化双份）、`brief-crosscheck.ts`、`brief-readiness.ts`、`brief-render.ts`、`executive-brief-export.ts`、模板/Skill/样本 |
| `basis/basis.json` + `BASIS.md` | **6 路** | `gates/basis.ts`、`basis-render.ts`、`studio.ts`、`basis-counts.ts`/`pack.ts`、Skill、样本 |
| `panel/verdicts/*.json` + `brief`/`PANEL` | **6 路** | `gates/panel.ts`、`panel-render.ts`、`brief-crosscheck.ts`、`studio.ts`、`process.ts`、`pack.ts`/`executive-brief-export.ts`、模板/Skill/样本 |
| `basis/sources.json` + `## Sources` | **5 路** | `gates/sources.ts`、`research.ts`、`basis-render.ts`、`hitl/egress.ts`、Skill/样本 |
| `scenarios/{model,timeseries}.json` + `SCENARIOS.md` | **5 路** | `shared/{what-if,multi-period-cashflow}.ts`、`lib/methods/*`、`scenario-render.ts`、`studio.ts`、Skill/样本 |
| `pev/*/{PLAN,EXECUTE,VALIDATE,DISPOSITION}.md` | **5 路** | 两套分叉模板、Skill/preset、`gates/pev.ts`、`brief-crosscheck.ts`、`projection.ts`/`process.ts`/`pack.ts` |
| `state.json` + `RUN_RECORD.md` | **4 路** | `state.ts`、`contracts.ts`、`init.ts`/`gates/record.ts`、`scaffold/templates/run/state.json`（空 `{}`）与样本 |
| `input/materials/manifest.json` | **3 路** | `shared/ingest-contract.ts`（缺 `schema` 校验）、`ingest.ts`、`sources.ts`/`basis-render.ts`/`projection-enrichment.ts` |
| `logs/migration.json` & `_run-settings.json` | **2–3 路** | `case-adopt.ts` vs `migrate.ts`、`run-settings.ts` 读写不对称 |
