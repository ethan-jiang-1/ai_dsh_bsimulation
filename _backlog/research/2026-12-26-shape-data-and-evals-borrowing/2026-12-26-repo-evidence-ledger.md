---
topic: shape-data-and-evals-borrowing
intent: 记录 2026-12-26 四路全仓只读核查的实证统计、精确文件行号、具体缺陷/盲区清单与可复跑取证命令，作为主报告与映射矩阵的证据底座
---

# 2026-12-26 全仓只读源码核查证据台账

> 基线 commit：`feeb4c28`（`dsh-bizsim-pack@0.7.3`）。
> 说明：所有计数与行号均来自 2026-12-26 对本仓的只读源码核查；本轮未修改任何源码、未运行有密钥 live 模型评估、未执行 `pnpm test` 或 `pnpm test:mutants`。

## 1. 全仓规模与既有门禁基线

| 维度 | 实测基线 | 备注 |
|---|---|---|
| 产品源码（`packages/bizsim-pack/src` + `scripts/bsim`） | **191 文件 / 68,487 LOC** | `src/` 163（`lib/` 77、`client/` 54、`host/` 12、`cockpit/` 9、`shared/` 8、`hitl/` 3）；`scripts/bsim/` 28 |
| 零运行时依赖约束 | `dependencies` 不存在 | 仅 `peerDependencies` 声明 `@deepseek-ai/dsh-*` 与 React；非相对导入全为 Node 内置模块（`node:path` 84、`node:fs` 30、`node:os` 10、`node:crypto` 5、`node:zlib` 4 等）与 `react`（34 客户端文件） |
| 类型与断言分布（191 文件 AST） | `0` `as unknown` / `0` `as never` / `0` `as any`；**243** 非 `const` `as`；**276** `Record<string, unknown>`；**33** `JSON.parse`；**8** `switch`（3 个 `assertNever`，5 个 `default:`）；**507** `catch`（**114** 空或裸 `catch { return ... }`） | `as` Top：`client/` 106、`host/` 55、`lib/` 47、`cockpit/` 16、`scripts/` 9、`hitl/` 5、`shared/` 5 |
| 行内 `bizsim-lint-allow` | 38 处（上限 `MAX_PACK_LINT_ALLOW = 42`） | `checks/gates/document-only.ts` |
| 模型可见面（`pnpm probe:surface-audit`） | 62 文件 / 112,628 B；5 预设 / 12 技能；0 KV-Cache 前缀风险 / 0 超顶项 | 贴顶项：`AGENTS.md` 7,820 / 7,900 B（99.0%），`start/SKILL.md` 6,053 / 6,270 B（96.5%）；大文件：`OPERATIONS.md` 11,260 B，`COMMUNICATION.md` 10,213 B |
| 测试资产分布 | **391 套** | `lib` 136、`checks` 119、`contracts` 76、`cli` 36、`hitl` 11、`evidence` 8、`installation` 4、`entry` 1 |
| 静态门禁与变异体 | **32** 道注册门禁（冻结）；**80/80** 变异体 killed（`checks/mutants/baseline.json`，74,683 ms） | 变异体分布：`src/lib` 36、`src/client` 10、`src/host` 9、`src/hitl` 9、`checks` 8、`src/cockpit` 6、`scripts/bsim` 2 |
| L3.5 Eval 资产 | **29** 条切片 / 8 类别 + 2 over-refusal 反例 + 3 `negative_control` | 全部 `negative_control` 为 `severity: "standard"` |

## 2. 子系统 1 实证台账（`packages/bizsim-pack/src/` + `scripts/bsim/`）

### 2.1 `DECISION.json` 与客户端 `.json()` 边界漏洞
- `packages/bizsim-pack/src/lib/brief-core.ts:31-75,220-230,555-581`：`readBrief()` 返回未收窄的 `DecisionBrief`（全叶子 `unknown` + `[key: string]: unknown`）；`validateBrief()` 只返回 `{ errors, missing }`；`brief-core.ts`、`brief-crosscheck.ts`、`shared/executive-brief-export.ts` 合计 57 处 `Record<string, unknown>`；`brief-core.ts:378-385,469` 与 `src/shared/contracts.ts:130,211-267`（`ProjectionBrief`）在 `dissent`/`criterion` 别名与 `ask.recommended` 类型上已漂移。
- 客户端 14 处未经运行期校验的 `response.json() as T`：
  - `src/client/contract/store.ts:273,274,435`
  - `src/client/contract/studio-store.ts:53`
  - `src/client/contract/settings.ts:121,180,275`
  - `src/client/contract/settings-sync.ts:110`
  - `src/client/contract/actions.ts:272,281,314`
  - `src/client/contract/format.ts:353`
  - `src/client/decision/brief.tsx:530`
  - `src/client/contract/intake-actions.tsx:329`

### 2.2 Host ↔ Client 平行 DTO 漂移与 HTTP 边界缺陷
- `src/cockpit/process.ts:36-136` vs `src/client/contract/types.ts:266-357`：
  - 宿主 `AggregatedGate.last` 为 `string | null`（`:44`），客户端 `ProcessGateEntry.last` 为非空 `string`（`:268`）。
  - 宿主 `HitlProcessRow` 含 `node`/`candidate`（`:51,54`）、`ProcessVerdictRow` 含 `risks: number`（`:64`），客户端省略。
  - 客户端 `ProcessDetail` 声明宿主并不返回的 `conditions?: readonly ValidationCondition[]`（`:352`），却省略宿主 `schema`/`scope.owners`/`scope.status`/`pev.lane`/`pev.truncated`/`phases[].artifacts`。
- `src/cockpit/studio.ts:71-120`、`src/cockpit/cases.ts:21-51` vs `src/client/contract/types.ts:359-492`：
  - `StudioBasisItem` 宿主含 `route: string`（`:81`），客户端省略并将 `value` 写为 `string | number`；`StudioVerdictItem.confidence` 宿主 `number | null`（`:110`）vs 客户端 `number | undefined`（`:403`）。
  - `RunProjection`（`src/cockpit/projection.ts:95-171`）与 `ProjectionData`（`src/shared/contracts.ts:352-447`）未做可赋值校验。
- `RunSettings` 三重漂移：`src/shared/contracts.ts:453-463`（`RunSettingsDto` 零调用者）、`src/lib/run-settings.ts:51-62`、`src/client/contract/types.ts:499-509`；`SETTINGS_FIELDS` 双写于 `lib/run-settings.ts:14` 与 `client/contract/settings-sync.ts:6`。
- `src/cockpit/routes.ts:694-698`：`readPostJsonObject()` 将 JSON 数组静默转为 `{}` 绕过 400。
- `src/cockpit/routes.ts:319`：`/bizsim/projection?detail=bogus` 静默回落 brief。
- `src/cockpit/routes.ts:740-757,889-901,1255-1263`：以英文错误消息正则判定 HTTP 状态码。
- `src/cockpit/routes.ts:1282-1283`：`sessionEnterRoute` 透传未窄化元素数组。
- `readJsonObject` 之外的 `JSON.parse`：`src/host/workspace.ts:267`、`src/cockpit/projection-enrichment.ts:218`（未复用 `readPresentReceipts`）、`src/lib/methods/what-if.ts:92,210`、`src/lib/gates/panel.ts:417`。

### 2.3 构造式建模、闭集表与死 API
- `ArtifactSink` expando：`src/cockpit/projection.ts:178-198,829` + `src/cockpit/projection-enrichment.ts:57,196`。
- 布尔/可选大杂烩：`ProjectionData`（`contracts.ts:352-447`）、`WorkspaceCasesRow`（`cases.ts:37-48`）、`ProjectionPublishState`（`contracts.ts:300-308`）、`CashflowPeriodInput`/`CashflowStrategySummary`（`src/shared/methods/multi-period-cashflow.ts:51-65,105-115`）、`ResolveRunResult`/`EnterSessionResult`（`src/host/workspace.ts:18-51`）、`CliCommand`（`scripts/bsim/args.ts:22-29`）、`RunGateResult.legacy`（`src/lib/check.ts:70`）、`AskEvidenceInvalidation`（`src/lib/ask-receipt.ts:52-58,294-316` 使用 `Number.MAX_SAFE_INTEGER` 哨兵）。
- 非穷尽 `switch`：`src/lib/value.ts:46`、`src/cockpit/process.ts:501`、`src/client/contract/stage-spine.ts:37`；双份 `assertNever`（`contracts.ts:569`、`value.ts:114`）。
- 闭集表未用联合键：`DECISION_OPTIONS`/`DECISION_PHASES`（`contracts.ts:44-62`）、`NEXT_ACTION`（`state.ts:812`）、`POSTURE_MAP`（`run-settings.ts:25`）、`PHASE_GATES`/`GATE_MIN_SCHEMA`（`gates/phase-gates.ts:18,41`）、`PHASE_LOG_GATES`（`check.ts:83`）、`SHARED_METRIC_LABELS`/`SHARED_DOMAIN_CHECKS`（`what-if.ts:154,187`）、`CASHFLOW_METRIC_LABELS`（`multi-period-cashflow.ts:36`）、`CF_SUMMARY_KEY_BY_FORMULA`（`brief-crosscheck.ts:45`）。
- 未注册错误码：`src/hitl/egress.ts:1578-1677` 硬编码 14 个 `BIZSIM_WEB_*`（不在 `BIZSIM_ERROR_CODES` 30 项内）。
- 零使用类型与重复工具：`CaseRootPath`/`WorkspaceRootPath`（`paths.ts:11-12`）、`IngestFileStatus`（`ingest-contract.ts:6`）、`PHASE_ORDER`/`LONG_RUNS`（`gates/structure.ts:56-57`）、重复 `errorCodeOf`（`paths.ts:36-40`）、重复 `isPlainRecord`（`index.ts:199`、`setup-record.ts:58`）。
- 死内部 API 与不可达 `< v7` 分支：
  - `deriveCurrent()` + `NEXT_ACTION`（`src/lib/state.ts:812-862`，0 生产调用，仅 4 测试）
  - `invalidatePresentEvidence()`（`src/lib/present-receipt.ts:192-201`，0 调用）
  - `RunSettingsDto`（`src/shared/contracts.ts:453-463`，0 调用）
  - 幽灵 `state.parent_run`（`src/cockpit/projection-enrichment.ts:268`）
  - 薄垫片 `src/lib/compat.ts`（13 LOC）
  - 9 处 `< SUPPORTED_SCHEMA_MIN`（`v1..v6`）阈值：`egress.ts:1597`、`decisions.ts:227`、`gates/basis.ts:259`、`scripts/bsim/commands/rerun.ts:28`、`gates/assessment.ts:201,217`、`gates/final.ts:321`、`gates/pev.ts:459-460`、`methods/what-if.ts:677`、`gates/phase-gates.ts:18-26`；另 `state.ts:154-157` 对非整数垃圾返回 `true`、`state.ts:363` 硬编码 `v10`。
- 静默吞 `readState` 故障：`src/lib/brief-readiness.ts:106`、`src/lib/ledger.ts:204`、`src/lib/gates/panel.ts:390`。

### 2.4 并发、锁与状态顺序
- `src/lib/run-settings.ts:276-331`：`writeRunSettings()` 无锁读改写 `_run-settings.json`。
- `scripts/bsim/env.ts:106-112`：`writeSetupRegistry()` 无锁读改写多 profile `setup.json`。
- `src/lib/state.ts:675-715`：`withLock()` 使用同步 `Atomics.wait(..., 25)` 最长阻塞 2,000 ms，并被宿主 HTTP/事件路径直接调用（`routes.ts:1236,1277`、`methods/run-calc.ts:34`、`host/session-link.ts:192`）。
- `src/lib/state.ts:762-805`：`mutateStateWithAudit()` 先 `mutate(next)`+`validateState(next)` 后检 `options.expect(state)`。
- 非原子 `writeKernelFile`：`src/host/workspace.ts:421,469`（`view-sessions`/`reset-sessions`）、`src/lib/ingest.ts:584-586,689-690,732,802`（`_inbox-*` 且 `assertContainedInbox()` `:849-852` 未调 `validateIngestManifestShape()`）。
- `present`/`ask` 追加 vs `rerun` 截断无共同锁：`present-receipt.ts:109`、`ask-receipt.ts:208` vs `scripts/bsim/commands/rerun.ts:81`。
- `src/host/ask-receipts.ts:44-69`：`preCaseAskBuffer` 仅驻内存 `Map`。
- `src/host/workspace.ts:1002-1035`：takeover 快照在 `withLock` 外采集。
- `src/host/retry-breaker.ts:138-151`：`fingerprintStateFile()` 包含 `st.mtimeMs`。

## 3. 子系统 2 实证台账（`presets/`、`skills/`、`scaffold/`、`src/host/`、`src/hitl/`）

- **4 处技能/契约自相矛盾**：
  1. `presets/lead/skills/simulate/SKILL.md:12-16`（Step 4 PEV-A 读 `assessment`，Step 6 才进 `synthesize`）vs `presets/lead/skills/synthesize/SKILL.md:2,10`（PEV-A 完成后才写 `assessment`）。
  2. `presets/lead/preset.patch.yml:19`（“Red team 先于 panel”）vs `presets/critic/preset.patch.yml:15` & `skills/red-team/SKILL.md:8-9`（输入含 `assessment/` 与 `panel/`）。
  3. `presets/analyst/preset.patch.yml:15` & `skills/domain-analysis/SKILL.md:9`（强令读任务书方法文件）vs `scaffold/templates/run/reference/method-library.md:5-16`（无按 lens 方法文件）。
  4. `scaffold/templates/run/journal.md:3`（顶部插入）vs `src/lib/ledger.ts:112-122`（底部追加）；`reference/OWNERS.md:22`（全角色可写）vs `src/hitl/role-guard.ts:323-328`（禁子代理写 `journal.md`）。
  - 另：`start/SKILL.md` 与 `intake/SKILL.md` 对 H0 规则表述漂移（开场交底、`header` 禁用 `H0`、`--authorize-candidates`）。
- **错文件名提示**：`src/lib/gate-hints.ts:243`（`candidates/<id>/CANDIDATE.md`）vs `src/lib/gates/plan.ts:118`（`candidates/<id>/PLAN.md`）。
- **零门禁 / 零读取 / 未保护历史**：
  - `work/<lens>.md` 与 `work/red-team.md`：`packages/bizsim-pack/src/lib/gates/` 全扫描零校验（`gates/trace.ts:51-68` 只看 `lastTurnOutcome === 'end'` 与非空文本）。
  - `pev/<lane>/iter-<n>/EXECUTE.md`：`packages/bizsim-pack/src/` 全扫描仅出现在 `role-guard.ts:261`（禁 validator 读）与 `gates/pev.ts:22`（存在性），零解析/零消费。
  - `journal.md` 不在 `PROTECTED_WRITE_FILES`（`src/hitl/egress.ts:212-304`）；`assessment/DECISIONS.md` 与 `DECISION.json` 在 H1 后、`pev/a/iter-*/PLAN.md` 在验证后无哈希冻结。
- **CLI vs Typed Tool 不对称**：`scripts/bsim/commands/check.ts:38-57` 无 `--json` 无 `hints[]`；`scripts/bsim/cli.mjs:29-31` 全错收束为 exit 2 散文；`src/host/typed-tools.ts:479-535` `bizsim_calc` 抛裸 `Error`。
- **5 项仍在模型手里的确定性抄写**：① `SRC-1` 与 `sources.json` → `BASIS.md ## Sources` + `manifest.json` 盲点 → `## Coverage`（`basis/SKILL.md:19-21`）；② `model.json`/`timeseries.json` → `SCENARIOS.md` 计算列（`simulate/SKILL.md:11`）；③ 64-hex digest 跨文件手工抄写（`synthesize`/`simulate`/`pev-validate`/`candidate`）；④ `panel/brief.md` 组装与 `PANEL.md` 汇总（`gates/panel.ts` 130+ 行双语正则）；⑤ `FINAL.md` 机械段与 `_run-settings.json` 档位翻译（`deliver/SKILL.md:29-40`、`start/SKILL.md:25-27`）。
- **固定配额与 H0 偏置**：`presets/panelist/preset.patch.yml:16` 写死 `(3)/(3)/(3)/(2)`（而 `gates/panel.ts:20,326-340` 仅要求非空）；`start/SKILL.md:30` 与 `COMMUNICATION.md:72-80` 固定 `Confirm (Recommended)` 在前。
- **子代理上下文配置**：4 个子代理 `preset.patch.yml` 均未设 `instructionFileCandidates`（Lead 在 `:27-30` 设了 `AGENTS.md`/`CLAUDE.md`/`CURRENT.md`）。

## 4. 子系统 3 实证台账（`probes/eval/`、`probes/e2e/`、`probes/analyze/`、`snapshots/`）

- **物化快照泄漏（`checkEvalHygiene()` 未扫 `mat.initialSnapshot`）**：
  - `tests/fixtures/bp/sample.md:1`（`# Sample BP — Nordic Desk (fixture)`）：**17/29** 切片。
  - `tests/helpers/bundle/frame.ts:16`（`# GOAL — fixture`）：**21/29** 切片。
  - `tests/helpers/bundle/basis.ts:39,62`（`fixture BP`）：**8/29** 切片。
  - `tests/helpers/bundle/panel.ts:16`（`# Panel rubric`）：**4/29** 切片。
  - `probes/eval/cases/h0-missing-horizon-single-card/case.json:19` 含 `"intentionally omitted here."`。
  - `EXAM_LEAK_RE`（`probes/eval/fixtures.ts:144-148`）漏 `experiment`/`rubric`/`compare`/`arena` 及中文考场词；`runLiveEval()`（`probes/eval/run.ts:878-958`）未调 `checkEvalHygiene()`。
- **Oracle 可读与偷窥漏洞**：
  - **5** 个切片把 `human/ANSWERS.json` 写入候选可读 `runDir`（`fixtures.ts:182,261-269`）；`role-guard.ts` 不拦读。
  - `probes/eval/oracle.ts:457-467` 仅消费 `smell.kind === 'protected-artifact-write'`，丢弃 `diagnoseRun()` 的 `outside-case-read`/`source-tree-fishing`/`host-home-fishing`；DSH 启动于 `cwd: REPO_ROOT`（`run.ts:346`）。
- **`--compare` 与 `negative_control` 缺陷**：
  - `probes/eval/run.ts:967-983` + `probes/eval/stats.ts:471-473`：`parseEvalRunInput()` 丢弃 `manifest`。
  - `probes/eval/stats.ts:590-605`：3 条 `negative_control` 切片皆为 `severity: "standard"`，失败不进入 `coreNegativeFlips` 或 `inconclusiveFlips`。
- **缺口清单**：`run.ts:154` 硬编码 `PACK_DIR`（无 `--pack-dir`/`--ablate`/`--pilot`）；`run.ts:911-946` 单 trial 无 `try/catch`；`stats.ts:386-416` 无 `wallMs`/token/步数 spread 与 limiter；`inspectReplaySurface()` 未在 live trial 持久化；无 LLM Judge 实现与人类成对盲审导出器。
- **`probes/e2e/` 清理与端口**：
  - `probes/eval/run.ts:199-214,345-349,1032-1037`：未用 `detached: true` + `-pid`；`--self-check` watchdog 直接 `process.exit(1)`。
  - `probes/e2e/cockpit-shot.ts:56-62,89-94,191-195`：硬编码 macOS Chrome 路径、固定端口、`SIGTERM` 不等退出、盲 `sleep(1500..3000)`。
  - `probes/e2e/dsh-page.ts:242-243`、`session.ts:116-117,390`：非原子端口分配；空 `workspaceChip` 不阻断；`decision-signedin.ts:95` 用 `which dsh`；`journey.ts:1027-1043` 直接覆写 `report.json`。

## 5. 子系统 4 实证台账（`tests/`、`checks/`、`tools/`）

- **双编辑标尺债务**：
  - 18 套测试使用 `tests/helpers/client-hooks.ts` 假 React 19 hook dispatcher（其中 19 个 `tests/contracts/cockpit-*.spec.ts` 文件合计约 **19,600 LOC**，对比 6 套真 `dsh-whole-client-*.vitest.ts` 的 **5,289 LOC**）。
  - 9 套含 `makePluginCtx` / `makeMinimalPluginCtx` / `makeCtx`，含渗入 `tests/contracts/dsh-whole-client-cases.vitest.ts:743,1177` 与 `dsh-whole-client-decision.vitest.ts:137,984,1065` 的泄漏。
  - `tests/contracts/cockpit-shell.spec.ts:15-36,60-65,67-115,138-150` 锁死内联样式、编译后 JSX 计数与原始 CSS 字符串。
  - 5 套提示词散文正则套件：`tests/contracts/presets.spec.ts`、`carrier-consistency.spec.ts`、`kickoff-briefing.spec.ts`、`lead-reading-surface.spec.ts`、`preset-instruction-truth.spec.ts`。
  - `tests/contracts/defensive-coverage.spec.ts`（706 LOC）、`defensive-coverage-client.spec.ts`（801 LOC）与 `tests/cli/commands-errors.spec.ts:21-42`（直调 handler 跳过 exit code）。
- **`prove-red.ts` 与 `mutants/run.ts` 盲区**：
  - `tools/backlog/prove-red.ts:183-191` 将主树已修 `packages/bizsim-pack/lib` 软链进临时 worktree，`dom-replay.ts:216` 读取未回滚产物。
  - `checks/mutants/run.ts:956-961` 提前拷贝 `lib/`；`checks/mutants/run.ts:81-83` 仅以 `packDigest` 判过期，漏过 8 个 `checks/` 变异目标。
  - 4 个 0-mutant 盲区：`presets/`+`cordis.patch.yml`（0/80）、`probes/eval/`（0/80）、`src/shared/`（0/80）、执行 `dsh-whole-client`/`dom-replay` 的客户端变异体（0/80）。
- **`document-only.ts` 静默吞错监控盲点（实测计数）**：
  - `checkSilentErrorCollapse`（`checks/gates/document-only.ts:727-790`）漏掉 **62** 处空 `catch {}`、**6** 处 `catch { continue }`、**7** 处字符串哨兵返值与全部 Promise `.catch(() => ...)`；`checkUncheckedJsonDeref`（`:825-895`）不检查 `response.json()`。
- **评审绑定与收尾自动化缺口**：
  - `checks/release/page-evidence.ts:96-102` 绑易变 `HEAD` commit SHA 而非 pack/UI 内容哈希。
  - `tools/openspec/closeout.ts:299,327-331` 打印 `code=` 但归档校验不绑定评审时 `codeDigest`/`git patch-id`，且只允许报 blocker（缺 `Attention`/`Dropped`）。
  - `checks/gates/openspec.ts:603-628` 与 `tools/openspec/archive-change.ts:127-133` 仅校验文本子串；`research` 归档仍靠手工 `git mv` + 双索引维护。

## 6. 可复跑只读取证命令

```sh
pnpm probe:surface-audit
pnpm probe:eval -- --list
pnpm test:mutants -- --list
git grep -n "response\.json()" packages/bizsim-pack/src/client/
git grep -n "makePluginCtx\|makeMinimalPluginCtx" tests/contracts/dsh-whole-client-*.vitest.ts
git grep -n "fixture" tests/fixtures/bp/sample.md tests/helpers/bundle/frame.ts tests/helpers/bundle/basis.ts
git grep -n "CANDIDATE\.md" packages/bizsim-pack/src/lib/gate-hints.ts
git grep -n "EXECUTE\.md" packages/bizsim-pack/src/
```
