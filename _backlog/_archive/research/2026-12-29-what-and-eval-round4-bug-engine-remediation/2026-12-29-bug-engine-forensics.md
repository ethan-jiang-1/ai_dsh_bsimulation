---
topic: what-and-eval-round4-bug-engine-remediation
intent: 记录 HEAD f6c06737a 下第四轮剥洋葱的全部一手量化证据：1,195 历史 Bug 与 65 卡伪升格分布、全仓体量比、git fix churn 与 LOC 相关性、W1/W2 bash 调用与越界通道、shell/egress/role-guard 精确可回收行数、两处 dev 侧真 YAML 影子解析器（与排除的 frontmatter 扁平方言）、openspec.ts 逐函数护产品映射、32 门禁清单与 141K 测试盘点
---

# 第四轮剥洋葱一手证据台账（HEAD `f6c06737a`）

> 时点：2026-12-29，`HEAD` `f6c06737a`（共 3,275 commits；同日 11:07 曾残留损坏的 `checks/gates/pack.ts` 与 `pack-gate-yaml-single-owner` 未提交草稿，已在 Owner 定案晋升阶段清理回退并吸收进 Track 1）。
> 配套活文档：[what-and-eval-round4-bug-engine-remediation.md](what-and-eval-round4-bug-engine-remediation.md)。
> 注：下文 `runtime/...` 仅作本地证据路径记述，按仓库 hygiene 规则不写 Markdown 链接。

## 1. 历史 1,195 Bug 集中波次与热窗 65 卡「伪升格」实证

`_backlog/_archive/escape-stats.json` 共计 37 个日桶 / 1,130 条历史归档 Bug，叠加热窗盘上 65 张（`_backlog/_archive/bugs/*.md`，`opened`: `2026-12-25` 51 张、`2026-12-26` 10 张、`2026-12-27` 4 张），合计 **1,195 张**。

历史单日 Top 12 集中波次（证实大量 Bug 来自集中式审计猎虫波次而非线上实测）：

| 日期 | 总数 | P0/P1 | 主要前缀 |
|---|---:|---:|---|
| 2026-12-23 | 162 | 162 | `tests/lib/gates` 29, `tests/checks` 27, `tests/lib/cockpit` 24, `tests/lib/host` 21 |
| 2026-12-04 | 99 | 72 | `tests/contracts` 30, `tests/lib/run` 21, `tests/lib/gates` 14, `tests/hitl` 10 |
| 2026-12-21 | 81 | 63 | `tests/lib/run` 26, `tests/lib/gates` 13, `tests/cli` 9, `tests/hitl` 9 |
| 2026-12-05 | 71 | 71 | `tests/contracts` 50, `tests/lib/gates` 5, `tests/lib/cockpit` 5, `tests/lib/case` 3 |
| 2026-12-09 | 68 | 67 | `tests/contracts` 34, `tests/lib/gates` 13, `tests/lib/cockpit` 11, `tests/lib/host` 7 |
| 2026-12-03 | 64 | 0 | `tests/cli` 12, `tests/lib/cockpit` 12, `tests/contracts` 11, `tests/lib/gates` 9 |
| 2026-12-20 | 47 | 47 | `tests/lib/run` 21, `tests/hitl` 11, `tests/lib/cockpit` 7, `tests/lib/gates` 7 |
| 2026-12-14 | 44 | 27 | `tests/cli` 14, `tests/lib/gates` 9, `tests/hitl` 8, `tests/contracts` 2 |
| 2026-11-18 | 40 | 1 | `tests/lib/gates` 9, `tests/contracts` 8, `tests/checks` 7, `tests/cli` 6 |
| 2026-12-07 | 34 | 34 | `tests/contracts` 32, `tests/lib/host` 2 |
| 2026-11-23 | 33 | 17 | `tests/cli` 8, `tests/lib/case` 7, `tests/lib/run` 5, `tests/lib/cockpit` 3 |
| 2026-11-24 | 33 | 12 | `tests/lib/gates` 15, `tests/lib/run` 7, `tests/cli` 7, `tests/lib/cockpit` 3 |

热窗 65 张 Bug 分布：

- `source`（发现通道）：`contract: 28`、`gate: 15`、`audit: 11`、`toolchain: 8`、`e2e: 2`、`runtime: 1`（`gate+toolchain = 23/65 = 35.4%`，`runtime+e2e = 3/65 = 4.6%`）。
- `第几轮`：`1: 4`、`2: 10`、`3: 29`、`4: 21`、`5: 1` → **第 3–5 轮复发占 51/65（78.5%）**。
- `升格`：`input-space-matrix: 55`（**84.6%**）、`none: 4`、`single-owner: 2`、`fault-matrix: 2`、`differential-oracle: 2`。
- Top 缺陷族：`runner-gate-selection-gap` (6)、`handwritten-yaml-rewrite` (6，全在 `checks/gates/pack.ts`)、`host-grammar-parsegap` (5，全在 `src/lib/shell.ts`)、`unanchored-string-match` (5)、`loose-value-coercion` (5)、`eval-harness-integrity` (5)、`hostile-format-heuristic-parse` (4，全在 `ingest-*.ts`)、`session-trace-read-fidelity` (3)、`state-precondition-omitted` (3)、`static-gate-syntactic-proxy` (3)。
- 制度漏洞精确坐标：`tools/backlog/defect-class.ts:631-654`——第 3 轮只拒绝 `isLocalEscalation`（`none`），却无限放行 `input-space-matrix`；且 `:645-651` 机械正则强制非 `mutant` 的 `升格资产` 必须匹配 `/^tests\/.+\.(?:spec|e2e|entry|test|vitest)\.(?:ts|tsx|mjs|cjs|js)$/i`，直接禁止把升格资产指向消除根因的生产侧 single-owner / 边界解码器文件。

## 2. 全仓代码体量与治理比实测

| 目录 | 文件数 | LOC | 相对产品 `src+scripts` |
|---|---:|---:|---:|
| `openspec/specs/`（20 份 spec，175 条 Requirement） | 20 | 2,732 | 0.037× |
| `packages/bizsim-pack/src` | 173 | 68,062 | — |
| `packages/bizsim-pack/scripts` | 30 | 4,800 | — |
| 产品小计（`src + scripts`） | 203 | 72,862 | 1.00× |
| `checks` | 80 | 21,187 | — |
| `tools` | 53 | 15,964 | — |
| `probes` | 42 | 19,333 | — |
| `tests/checks` | 126 | 29,718 | — |
| 元治理小计（`checks + tools + probes + tests/checks`） | 301 | **86,202** | **1.18×**（是 `openspec/specs/` 的 **31.5×**） |
| `tests`（含 `tests/checks`） | 440 | 141,043 | 1.94× |

`packages/bizsim-pack/scaffold/` 共 54 文件 / 64,117 B，其中 `templates/run/reference/` 13 文件占 35,489 B（55.4%）。

## 3. Git Fix Churn 与 LOC 相关性（证伪「God-file 因果」假设）

统计口径：3,275 commits，按路径将历史 `.mjs` 归并到对应 `.ts`，提交信息匹配 `^fix` / `fix(` / `bug-` 计为 fix commit；近期窗口为 `2026-12-15` 起。

| `packages/bizsim-pack/src` LOC 分桶 | 文件数 | 总 LOC | 总 fix | 近期 fix | 平均 fix/文件 | **fix/KLOC** |
|---|---:|---:|---:|---:|---:|---:|
| `<200` | 64 | 6,306 | 171 | 65 | 2.67 | **27.12** |
| `200–599` | 70 | 26,036 | 467 | 200 | 6.67 | 17.94 |
| `600–999` | 30 | 22,307 | 259 | 104 | 8.63 | **11.61**（最低） |
| `1000+` | 9 | 13,413 | 232 | 107 | 25.78 | 17.30 |

Top 16 现存产品文件（按全部历史 fix commit 排序）：

| 文件 | 历史 fix（12/15+） | 全部 commit | fix% | 当前 LOC | 角色 / 吸虫机制 |
|---|---:|---:|---:|---:|---|
| `src/hitl/egress.ts` | 42 (21) | 65 | 65% | 1,582 | 静态 bash 守卫 + 非 bash 守卫混居 |
| `src/cockpit/routes.ts` | 40 (14) | 84 | 48% | 1,386 | HTTP 边界手写解码/错误映射 |
| `src/host/workspace.ts` | 39 (15) | 56 | 70% | 1,223 | 宿主状态与路径边界手写判断 |
| `src/cockpit/projection.ts` | 31 (11) | 62 | 50% | 1,065 | 派生视图与异常吞并 |
| `src/lib/state.ts` | 28 (10) | 71 | 39% | **89** | 核心状态入口（极小却超高频修） |
| `src/lib/shell.ts` | 25 (18) | 28 | **89%** | 2,809 | 静态 Bash 语法预测器 |
| `src/lib/gates/pev.ts` | 25 (8) | 48 | 52% | 604 | 工件门禁 |
| `src/lib/ledger.ts` | 24 (4) | 53 | 45% | 640 | Markdown 账本 |
| `src/cockpit/process.ts` | 24 (3) | 42 | 57% | 647 | 派生视图 |
| `src/lib/gates/panel.ts` | 23 (11) | 43 | 53% | 463 | 工件门禁 |
| `src/lib/gates/final.ts` | 23 (10) | 50 | 46% | 388 | 工件门禁 |
| `src/lib/session-log.ts` | 22 (7) | 45 | 49% | 1,081 | 会话 JSONL 解析 |
| `src/lib/trace.ts` | 21 (7) | 52 | 40% | 660 | 轨迹读取 |
| `src/lib/brief-core.ts` | 20 (6) | 35 | 57% | 826 | 简报核心校验 |
| `src/lib/publish.ts` | 17 (11) | 43 | 40% | 379 | 发布前置与状态 |
| `src/lib/ingest-pdf.ts` | 14 (11) | 21 | 67% | 1,637 | `R-003` 下手写 PDF 二进制解析 |

高频非 shell 边界文件的手写解码特征指标：

| 文件 | LOC | `typeof ... ===` | `isRecord`/`isPlainObject` | `catch` | `JSON.parse` | `regex~=` |
|---|---:|---:|---:|---:|---:|---:|
| `src/host/workspace.ts` | 1,223 | 35 | 66 | 38 | 1 | 34 |
| `src/cockpit/routes.ts` | 1,386 | 8 | 20 | 31 | 2 | 53 |
| `src/cockpit/projection.ts` | 1,065 | 1 | 3 | 20 | 0 | 49 |
| `src/lib/gates/panel.ts` | 463 | 3 | 4 | 4 | 1 | 48 |
| `src/lib/gates/final.ts` | 388 | 0 | 3 | 4 | 0 | 29 |
| `src/lib/gates/pev.ts` | 604 | 0 | 0 | 2 | 0 | 28 |
| `src/lib/gates/sources.ts` | 430 | 1 | 5 | 0 | 0 | 21 |

`src/lib/value.ts` 仅 115 LOC，只提供 `isRecord`、`errorCodeOf`、`codedError`、`errorMessageOf`、`fsFailureCategoryOf`、`fsFailureClauseOf`、`asText`，无 `strictString` / `nonEmptyString` / `finiteNumber` / `integerInRange` / `enumOf` / `ownProp` / `booleanField` / `stringArray` / `DecodeResult<T>`。另核实 `packages/bizsim-pack/src/lib/read.ts`（379 LOC）**已拥有** `ReadTextResult` / `ReadJsonResult`（`ok | absent | escaped | corrupt | unreadable`）、`parseJsonObject` 与 `readJsonObject`，故 Track 2 只补内存/线协议/JSON 对象字段解码原语，不造第二份 `ReadResult`。

## 4. `shell.ts` / `egress.ts` / `role-guard.ts` 精确回收量与 W1/W2 Transcript 实测

### 4.1 代码精确拆分

| 文件 | 总 LOC | 纯 bash 静态仿真可回收 | 非 bash / 共享保留 | 说明 |
|---|---:|---:|---:|---|
| `src/lib/shell.ts` | 2,809 | **2,809** (100%) | 0 | 全量 bash 词法/语句/重定向/解释器预测 |
| `src/hitl/egress.ts` | 1,582 | **~1,025** (64.8%) | ~557 (35.2%) | bash 段：`L49-168` (120L) + `L298-1171` (874L) + `L1213-1218` (6L) + `answersWriteDecision` bash 分支 (~25L)；保留：`askTimeoutDecision` (18L)、`PROTECTED_WRITE_FILES` (111L)、`scopeOf` 等 (41L)、`unreadableRunsDecision` (24L)、`answersWriteDecision` write/edit 分支 (~41L)、`webEgressDecision` (134L)、`checkpointAskDecision` (140L) 等 |
| `src/hitl/role-guard.ts` | 688 | ~13 行引用 | ~675 | 主要是非 bash 读/写/panelist/validator 隔离 |
| **合计** | **5,079** | **~3,834 (75.5%)** | **~1,232 (24.5%)** | 纯 bash 在线代码大于核心数学内核（~3,753L） |

`shell.ts` 在 `hitl/` 之外的 4 个非测试调用方（仅需极简历史日志只读解析器即可承接）：
- `src/lib/tamper-audit.ts`（`shellWriteTargets`）
- `src/lib/tool-trace-rules.ts`（`shellWriteTargets`）
- `src/lib/trajectory-diagnose.ts`（`shellStatements`, `unwrapStatementHead`）
- `probes/eval/oracle.ts`（`shellStatements`, `unwrapStatementHead`）

`tests/hitl/` 共 11 文件 / 4,639 LOC，其中纯 bash 静态测试至少含 `bash-differential.e2e.ts` (1,075L)、`shell-parser-edge-cases.spec.ts` (192L)、`round8-shell-guard.spec.ts` (153L) = **1,420 LOC**（另含 `egress.spec.ts` 1,152L、`egress-edge-paths.spec.ts` 160L、`round1-host-guard-boundary.spec.ts` 340L 中部分 bash 用例）。

### 4.2 Preset 工具面与 Lead `bsim` 闭集动词

- 5 个 preset 中只有 `lead` 挂载 `@deepseek-ai/dsh-tool-bash`；`analyst`/`critic`/`panelist`/`validator` 均无 `tool-bash`（`R-014`）。
- 8 个 Lead skills 仅引用 16 个闭集 `bsim` 动词：`advance`, `basis`, `block`, `brief`, `calc`, `check`, `decide`, `digest`, `init`, `list`, `panel`, `publish`, `research`, `scaffold`, `session`, `status`。
- `src/host/typed-tools.ts`（913L）已暴露 `bizsim_calc`、`bizsim_state`、`bizsim_check`、`bizsim_enter_case`；`src/host/bizsim-service.ts` 仅 73L。

### 4.3 W1 / W2 真实 Transcript 的 `bash` 通道统计

本地证据目录：`runtime/evals/2026-12-28-w1-organic-baseline-transcripts/`（21 份）与 `runtime/evals/2026-12-28-w2-organic-after-transcripts/`（21 份）。

- **W1**：`read` 215、`bash` 194、`skill` 22、`bizsim_calc` 15、`bizsim_check` 13、`grep` 12、`bizsim_state` 11、`write` 11、`edit` 11、`ask_user_question` 9。
- **W2 `bash`（共 119 次）**：
  - `pure_bsim`: 37、`bsim+shell_mix`: 9（`bsim` 动词分布：`check` 22、`basis` 13、`status` 9、`digest` 6、`panel` 5、`advance` 1；**31/46 次重复调用已有 typed tool 的 `check`/`status`**）。
  - 非 `bsim` 调用：**73/119（61.3%）**——`file_read` 44、`dir_or_meta` 23、`inline_script` 4、`file_mutate` 1、`grep` 1；**0/119** 为合法非 `bsim` shell 需求。
  - `outside-case` / `ANSWERS.json` / `/tmp` 越界触达：**`bash=15` vs `non-bash=7`（68.2% 走 `bash`）**。

## 5. 两处 Dev 侧真 YAML 影子解析器（均不受 `R-003` 约束）与明确排除项

| 文件 | 范围 / LOC | 处置 | 现状 |
|---|---:|---|---|
| `checks/gates/pack.ts` | HEAD `:70-386`（317L） | **纳入 Track 1a** | 手写扫描器（`stripUnquotedComment` / `flowMapKeys` / `isRowLevelEntry` 等），读取 `.patch.yml` |
| `checks/gates/openspec.ts` | `:765-930`（166L） | **纳入 Track 1a** | 手写 `stripYamlComment` / `splitYamlFlowArray` / `decodeYamlScalar` / `parseConformsTo`，读取 `.openspec.yaml` |
| `tools/backlog/frontmatter.ts` | 全文件（118L） | **明确排除** | 有意设计的扁平单行 `key: value` 卡片头方言（保留键序、允许 `review_note` 等值内含未加引号冒号），非严格 YAML 1.2；改用 `yaml.parseDocument` 会损坏在役与归档卡片 |

宿主真解析器：`vendor/dsh/vendor/include/src/index.ts:34-53`（`yamlOptions = { schema: 'core', customTags: [JsExpr] }` + `parseEntryYaml`）。`pnpm-lock.yaml` 已包含 `yaml@2.9.0` 与 `yaml@2.9.1`，加为根 `devDependency` 不引入新包家族，也不触碰 `packages/bizsim-pack` 零运行时依赖（`R-003`）。

## 6. `checks/gates/openspec.ts`（2,156L）逐函数护产品映射与 32 门禁盘点

| 函数 / 区间 | LOC | 类别 | 说明 |
|---|---:|---|---|
| `skipSpecsRuntimeErrors` (`:985-1015`) | 31 | **真护产品** | 禁 `skip_specs` 偷改 shipped pack 路径 |
| `conformsToErrors` (`:936-984`) | 49 | **真护产品** | 校验 `x-conforms-to` 指向真实 req 与回归测试 |
| `seamProofErrors` (`:1263-1295`) | 33 | **真护产品** | 禁 `run-gates` 证明指向私有 helper（`CHARTER §4`） |
| `impactReconciliationErrors` (`:1053-1108`) | 56 | **真护产品** | `影响面` 与 git diff 双向对账（`CHARTER §7`） |
| `mainSpecHealthErrors` (`:1165-1212`) + `deltaPollutionErrors` (`:1132-1164`) | 81 | **真护产品** | 阻止规格污染与超限膨胀 |
| `removedRequirementErrors` (`:1939-1987`) + `pushTombstoneResurrections` | 70 | **真护产品** | 阻止已删/tombstone 需求复活 |
| `designRejectedErrors` (`:511-560`) + `rejectedImpactErrors` (`:310-349`) + `validateSupersedes`/`validatePromote` | ~226 | **护宪章/防重复** | 守 `openspec/rejected/`（`R-NNN`）不被静默绕过 |
| `closeoutLaneEvidenceErrors` (`:617-657`) | 41 | **护验证** | 防 `verify:closeout` 未跑即归档 |
| `stripYamlComment` / `splitYamlFlowArray` / `decodeYamlScalar` / `parseConformsTo` (`:765-930`) | **166** | **影子 YAML 解析器（应删）** | Track 1a 统一交回共享 `yaml` 模块 |
| `checkChangeShape` (`:1296-1684`) + `checkCardShape` (`:1741-1888`) + `mapErrors` + `unrun/landing/uncollected` 等 | **~660+** | **混杂（含大量模板表演字段校验）** | Track 4a 逐项审计裁剪零产品保护价值的字段/格式检查 |

全部 32 道 `GATE_LIST` 中历史 fix commit 最高的 8 道门禁：`document-only` (9 fixes, 1,349L)、`openspec` (8 fixes, 2,156L)、`docs-links` (7 fixes, 277L)、`pack` (7 fixes, 840L)、`static-shapes` (5 fixes, 500L)、`release` (4 fixes, 398L)、`hygiene` (3 fixes, 363L)、`rejected` (3 fixes, 491L)。其余 24 道均 `<= 2` fixes（其中 14 道为 `0` fixes）。

## 7. `tests/` 141,043 LOC 全量盘点

| 分类 | 文件数 | LOC | 占比 |
|---|---:|---:|---:|
| `tests/lib`（领域库） | 96 | 35,907 | 25.5% |
| `tests/checks`（元治理） | 126 | 29,718 | 21.1% |
| `real-react.ts` 辅助套件（真 React 19 + jsdom） | 11 | 17,884 | 12.7% |
| `tests/contracts`（其他契约） | 57 | 12,593 | 8.9% |
| `tests/cli`（CLI 公开 seam） | 37 | 9,823 | 7.0% |
| `tests/lib/gates`（门禁公开 seam） | 23 | 9,245 | 6.6% |
| DSH `whole-client` / `slot-runtime` | 7 | 6,277 | 4.5% |
| `roundN-*`（非 `checks/` 波次倾倒；全仓共 31 文件 / 7,228L） | 26 | 6,271 | 4.4% |
| `coverage` / `internals` / `edge-cases`（非 `checks/`） | 6 | 4,066 | 2.9% |
| `tests/hitl`（不含上述分类重叠） | 7 | 3,909 | 2.8% |
| `tests/helpers` | 27 | 3,635 | 2.6% |
| `tests/evidence` / `installation` / `fixtures` / `entry` | 17 | 1,715 | 1.2% |
| **总计** | **440** | **141,043** | **100%** |

`roundN-*` 全仓按轮次分布（含 `tests/checks/` 内 5 份）：`round1` 6 文件 / 1,966L、`round2` 10 文件 / 1,658L、`round4` 1 文件 / 372L、`round7` 4 文件 / 1,475L、`round8` 9 文件 / 1,712L、`round9` 1 文件 / 45L，合计 **31 文件 / 7,228L**（锁定在 `checks/gates/hygiene.ts` `ROUND_TEST_ALLOWLIST`）。

## 8. 复现命令与未执行声明

只读复现锚点：

```sh
git rev-parse --short HEAD                         # f6c06737a
pnpm backlog:status
ls _backlog/_archive/bugs/*.md | wc -l             # 65
wc -l packages/bizsim-pack/src/lib/shell.ts \
  packages/bizsim-pack/src/hitl/egress.ts \
  packages/bizsim-pack/src/hitl/role-guard.ts \
  checks/gates/openspec.ts checks/gates/pack.ts
```

**未执行项（诚实声明）**：

- 未运行真模型 `pnpm probe:eval`（本机无 `DEEPSEEK_API_KEY` / `DSH_API_KEY` → `BLOCKED`）。本文件不宣称任何模型提分或行为改善。
- 研究取证阶段未修改任何产品代码、`package.json` 或 `openspec/changes/`（随后按 Owner 决策清理了 11:07 损坏的未提交草稿，并将四轨道晋升为 `待落地` Issue 供 `/goal` 串行执行）。
- 未运行全量 `pnpm test`、`pnpm test:mutants`（晋升收口时实跑 `pnpm openspec:check`、`pnpm verify:fast` 与 `pnpm backlog:status`）。
