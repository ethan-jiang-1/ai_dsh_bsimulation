---
status: 已结
opened: 2026-12-05
type: Task
review: agent
reviewed: 2026-12-05
reviewer: subagent:8240e1ca
review_note: APPROVE by subagent:8240e1ca; AC1: checks/quality/baseline-guard.mjs + tests/checks/gates/baseline-guard.test.mjs; AC2: tests/contracts/template-skill-gate-conformance.spec.mjs; AC3: probes/e2e/consistency.mjs + tests/lib/cockpit/consistency-oracle.spec.mjs; AC4: checks/mutants/run.mjs (M55..M59) + checks/mutants/baseline.json (59/59); AC5: checks/test/suite-census.json + tests/contracts/README.md + tests/contracts/doc-structure.spec.mjs
---

# Issue: New-file coverage cap, executable template/skill gate conformance, writer-derived oracle, and blindspot mutants

## 问题与期望结果

[post-ux-escape-autopsy.md](../../research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md) 暴露出四个直接导致高危缺陷在全绿门禁下漏网的校验漏洞：

1. **`baseline-guard.mjs:180-185` 新文件覆盖率零封顶漏洞**：仅拦已有文件放宽 `maxUncovered`，导致新合入的 `ingest-pdf.mjs:108`、`ingest.mjs:57`、`ingest-ooxml.mjs:21`、`intake-actions.mjs:29` 一次性带入 200+ 行未覆盖代码。
2. **模板/技能与运行态门禁双轨脱节（C6：6 张 P1）**：`BUG-497`/`512`/`513`/`543`/`544`/`545` 反复暴露 `SKILL.md` 与 `scaffold/templates/` 中的列名、必填文件或顺序被 `bsim check` 拒绝，而所有门禁单测都用手写合法夹具。
3. **F1 试点 oracle 在 48 小时内被同族 `BUG-533` 击穿**：`probes/e2e/consistency.mjs:159-188` 用手写 3 条 `if (phase === ...)` 分支检查完备性，而非从写者 `DECISION_PHASES` × `decisionRejection` 自动穷举。
4. **高频故障模块 0 变异体盲区**：`projection.mjs`、`intake-actions.mjs`、`decision-studio.mjs`、`tool-views.mjs`、`ingest-pdf.mjs` 全部为 0 变异体。

期望结果：封堵新文件覆盖率空洞、让已交付模板与技能接受真实门禁校验、将一致性 oracle 升级为写者驱动的穷举检查，并补齐 5 处高危 0-mutant 盲区。

## 当前情况

- `checks/quality/baseline-guard.mjs` 的 `checkCoverageRelaxation` 对 `!baseFiles[file]` 只检查 `ignore`，未校验新文件 `maxUncovered` 上限。
- `tests/contracts/` 尚无把 `packages/bizsim-pack/scaffold/templates/run/**` 实例化后喂给 `runGate(...)` 的测试，也未系统交叉校验 `SKILL.md` 表格列名/必备产物与 `src/lib/gates/` 规则。
- `probes/e2e/consistency.mjs` 仅手写枚举 `intake`/`basis`/`reviewed` 三处特例。
- `checks/mutants/run.mjs` 现存 54 个变异体，`projection.mjs`/`intake-actions.mjs`/`decision-studio.mjs`/`tool-views.mjs`/`ingest-pdf.mjs` 均为 0。

## 未决问题

- none（所有实现路径均在只读排查 `baseline-guard.mjs`、`decisions.mjs`、`consistency.mjs`、`scaffold/templates/` 与 `presets/*/skills/` 后确认）。

## 下一步

通过 `pnpm openspec:new new-file-coverage-cap-and-dual-track-conformance --issue 2026-12-05-new-file-coverage-cap-and-dual-track-conformance --no-spec` 开变更，按下方计划落地、独立子代理复核并归档收结。

## 方案与取舍

已排查 `openspec/rejected/{repo,agent,run}.md` 与 `openspec/triggers.md`：
- 遵守 `R-053`（单向棘轮、禁止静默放宽基线，新文件超限必须走 `BSIM_ALLOW_BASELINE_RELAX` 显式豁免）；
- 遵守 `R-018`（不手抄影子命令/门禁清单，直接导入 `packages/bizsim-pack` 真实门禁与常量）；
- 遵守 `R-052`（变异体指向公共 `runGate`/CLI 或对应公共入口测试套件，不得指向内部 helper 套件）；
- 未命中任何活跃触发器。

实施计划：
1. **修补 `checks/quality/baseline-guard.mjs`**：在 `checkCoverageRelaxation` 中对新加入 `coverage-baseline.json` 的生产文件施加硬上限（`NEW_FILE_MAX_UNCOVERED = { host: 8, client: 12 }`），超限必须显式声明 `BSIM_ALLOW_BASELINE_RELAX`；在 `tests/checks/gates/baseline-guard.test.mjs` 新增正反单测（host=9 拒绝、client=13 拒绝、host=8/client=12 放行、带显式 reason 放行）。
2. **在 `tests/contracts/` 新增 `template-skill-gate-conformance.spec.mjs`**：
   - 将 `packages/bizsim-pack/scaffold/templates/run/` 下的核心模板（`assessment/ASSESSMENT.template.md`、`candidates/CANDIDATE.template.md`、`candidates/PEV-C/*.template.md`、`pev/a/*.template.md`、`panel/brief.template.md`、`panel/verdict.template.json`、`deliverables/FINAL.template.md`）填入最小非占位值后，直接喂入真实 `runGate(...)` 断言通过，并附负例证明删除模板必备节/列会导致门禁失败；
   - 交叉校验 `presets/lead/skills/{synthesize,basis,candidate,deliver}/SKILL.md` 与 `presets/validator/skills/pev-validate/SKILL.md` 的必备列名、关键路径与推进顺序，确保与 `src/lib/gates/` 契约一致。
3. **升级 `probes/e2e/consistency.mjs` 写者驱动完备性检查**：在 `oracleProblems` 中遍历 `DECISION_PHASES` × `DECISION_OPTIONS` 与 `decisionRejection`，在非终态运行下校验「凡写者存在可推进/必答选项且当前未由已确认行满足的阶段检查点，投影不得返回 `hitl = null`」，并在 `tests/lib/cockpit/consistency-oracle.spec.mjs` 补齐 `known-bad` 负例（覆盖 `intake`/`basis`/`reviewed` + `candidate_selection=build_alternatives` + `candidate_disposition`）。
4. **补齐 5 处高危 0-mutant 盲区（`checks/mutants/run.mjs`）**：新增 `M55..M59` 分别覆盖 `src/cockpit/projection.mjs`（`build_alternatives` 隐藏 HITL）、`src/client/surfaces/intake-actions.mjs`（缺 `TokenSpan`）、`src/client/surfaces/decision-studio.mjs`（切 `runPath` 漏重置 `overrides`）、`src/client/surfaces/tool-views.mjs`（`openFile` 丢 `runPath`）、`src/lib/ingest-pdf.mjs`（`dx 0 Td` 插入换行），全量跑通 `pnpm test:mutants` 并更新 `checks/mutants/baseline.json`（59/59 全杀）。

## 验收标准

- AC1: `checks/quality/baseline-guard.mjs` 对新加入 `coverage-baseline.json` 的文件强制 `host <= 8`、`client <= 12` 上限，`tests/checks/gates/baseline-guard.test.mjs` 全绿且覆盖超限拒绝与豁免放行。
- AC2: `tests/contracts/` 新增 `template-skill-gate-conformance.spec.mjs` 将 `scaffold/templates/run/` 关键模板实例化跑过真实 `runGate(...)` 并校验 `SKILL.md` 与门禁契约一致，全绿且含负例。
- AC3: `probes/e2e/consistency.mjs` 的 `oracleProblems` 基于 `DECISION_PHASES` + `decisionRejection` 检查待答 HITL 完备性，`tests/lib/cockpit/consistency-oracle.spec.mjs` 全绿且覆盖 `known-bad` 负例。
- AC4: `checks/mutants/run.mjs` 新增 `M55..M59` 覆盖 5 处 0-mutant 热点文件，`pnpm test:mutants` 达到 59/59 全杀并刷新 `checks/mutants/baseline.json`。
- AC5: `checks/test/suite-census.json` 与 `tests/contracts/README.md` 同步更新，`pnpm verify:fast` 与 `pnpm test:checks` 全绿。

## Change map
- change_count: 1
- changes: new-file-coverage-cap-and-dual-track-conformance
- why_this_many: 全部改动属门禁质量护栏、探针 oracle、变异体与契约测试（`skip_specs: true`，不改产品运行时行为），聚焦「新代码覆盖率封顶与双轨/写者一致性」一个内聚质量治理变更。
- not_split_because: 覆盖率新文件封顶、模板-门禁可执行校验、写者驱动 oracle 与 5 个热点变异体均无外部产品行为 delta，合并为单变更可一次完成基线刷新与审核。
- landing_order: 1. new-file-coverage-cap-and-dual-track-conformance

## 落地关联

- change: `new-file-coverage-cap-and-dual-track-conformance` (archived 2026-12-05)
