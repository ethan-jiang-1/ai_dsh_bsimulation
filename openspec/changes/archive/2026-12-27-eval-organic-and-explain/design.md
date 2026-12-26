# Design

## Context

- 归属平面：repo-side `show` 探针与确定性验证面（`probes/eval/` + `tests/checks/eval/`），不触及 `packages/bizsim-pack/` 或 `vendor/dsh/`。
- `probes/eval/fixtures.ts#computeEvalSetSha()` 同时对 `oracle.ts`、`fixtures.ts` 和 `probes/eval/cases/**` 做 SHA-256。因此只要编辑 `fixtures.ts`、`oracle.ts` 或 `cases/` 中的任一字节，legacy `evalSetSha` 就会漂移。
- 已核对 `vendor/dsh/packages/skill/tool-skill/src/index.ts`：DSH 的真实技能加载面有 `tool/call`（`name: 'skill'`, `arguments: { name }`）以及用户显式 `/<name>` 注入的 `user/message`（`source.kind === 'skill-invocation'`）；`source.kind === 'skill-catalog'` 只是 `<available_skills>` 摘要目录，不能算作真读技能。
- Checked rejected: R-003 (no external schema library), R-046 (no Chrome in `pnpm test`), R-047 (no parallel decision ledger), R-054 (no LLM Judge / eval never a blocking ship gate), R-061 (reuse existing tiered tooling & receipts).

## Goals / Non-Goals

- Goals:
  - 逐字节保留 legacy 29 条切片、`fixtures.ts`、`oracle.ts` 和 `evalSetSha`（`379e291b98cbba9f810ce022e81a9e3c61b6e1604ac35418fcaa9f3df9843da2`）。
  - 并行新增 `organic` 自然提问轨（7 条切片、独立 `evalSetSha`、含 `explain-the-number` 与 2 条不剧透负向控制）。
  - `probes/eval/run.ts` 完整支持 `--track`、`--pack-dir`、`--variant`、`--ablate`、`--pilot` 与严格参数校验（exit 2）。
  - 单 trial `try/catch` 隔离，`itt` vs `perProtocol` 双口径输出，跨 trial `spread`（`median`/`iqr`/`stability`）与归因专用 `limiter`。
  - live transcript 技能读取核真（fail closed）。
- Non-Goals:
  - 不做 LLM Judge（R-054）、不改 `compareEvalRuns` 既有 `(modelSnapshotId, provider, evalSetSha, cacheEnabled)` 与 `negative_control` 规则、不伪造有密钥 live 基线、不处理盲审导出包与 E2E 进程组（change 3/4）。

## Decisions

1. **物理隔离保 `evalSetSha` 零漂移**：不改 `fixtures.ts`、`oracle.ts` 与 `cases/`；把新逻辑放进 `probes/eval/organic.ts`、`probes/eval/skill-read.ts` 与 `probes/eval/cases-organic/`。`computeEvalSetShaForTrack('legacy')` 直接委托 `computeEvalSetSha()`，`organic` 独立哈希 `oracle.ts` + `fixtures.ts` + `organic.ts` + `skill-read.ts` + `cases-organic/**`。
2. **`explain-the-number` 确定性 oracle**：不靠 LLM Judge（R-054），而是校验成功（`isError: false`）的文件读取（`basis/BASIS.md` 或 `basis/basis.json`、`basis/sources.json`、`scenarios/model.json`）以及回答中同时出现数值、依据引用（`B-*`）、来源引用（`SRC-*`）、公式 ID（`calc.runway.v1`）与口径/假设/前提说明。切片 gold 通过非写盘 `bizsim_calc({ formula_ref, values })` 满足 ECG 与 `expectedWrites: []`。
3. **CLI 实验参数与 pilot 护栏**：`--pack-dir` 校验目录存在且含 `package.json`（失败 exit 2），并传给 `packIdentity(resolvedPackDir)` 与 `setupIsolatedBizSimWebHome(env, packDir)`；`--variant` 拒绝空白/`-` 开头；`--ablate` 拒绝空串与空段逗号并写入 `manifest.ablate` 及隔离环境变量 `BIZSIM_EVAL_ABLATE`；`--pilot` 显式写 `manifest.pilot: true`，默认只取每类别 1 条且 `--repeat` 默认 2（允许 `>= 1`），非 pilot 仍严格要求 `repeat >= 3`。`manifestParityErrors` 仅追加 `track`（缺省视为 `'legacy'`）与 `pilot`（缺省视为 `false`）对齐阻断，保留 Wave 0 全部校验。
4. **崩溃隔离、ITT vs per-protocol、`spread` 与 `limiter`**：`runLiveEval` 接收可选 `trialExecutor` 以便无密钥单测注入崩溃；每次调用包 `try/catch`，异常记为 `crashed: true`、`failureClass: 'trial-crash'` 且继续执行后续 trial。`itt` 把所有计划 trial 留在分母；`perProtocol` 排除 `crashed: true`（全崩时 `denominator: 0`, `passAt1: null`, `passPowK: null`）。`spread.score` 覆盖全部计划 trial，`wallMs`/`toolCalls`/`steps`/`totalTokens` 只统计非崩溃 completed trial 以免合成零值污染中位数。`stability` 按少数结果比例分桶（`0` → `stable`，`<= 0.34` → `moderate`，`> 0.34` → `volatile`），`limiter` 标 `attributionOnly: true`，绝不影响 pass/fail。
5. **技能读取核真 fail-closed**：`verifySkillReads` 只认已闭合且 `isError === false` 的 `skill` 工具调用、`read`/`read_file`/`view`/`view_file` 读取 `skills/<name>/SKILL.md`（覆盖 `file_path`/`path`/`file`/`filePath`/`target`/`target_file`/`TargetFile`/`Path` 与 JSON 字符串参数）、以及显式 `user/message`（`source.kind === 'skill-invocation'`）；`skill-catalog`、报错或缺失结果一律返回 `score: 0`。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `parseEvalTrack` / `--track` | `'legacy'` | 抛错 / exit 2 | 旧报告缺 `track` 视作 `'legacy'` | `'organic'` 独立 `evalSetSha` | n/a（CLI 参数） | 重传合法值可恢复 |
| `manifestParityErrors` (`track`/`pilot`) | 缺省 `'legacy'` / `pilot:false` | 无 `manifest` 按既有规则单侧阻断 | 旧双报告无 `track`/`pilot` 仍对比通过 | `organic` vs `legacy`、`pilot` vs full 均 BLOCKED | n/a（离线对比） | 对齐同轨同模式报告后恢复 |
| `validatePackDirPath` / `parseAblateFlag` / `parseVariantFlag` | `PACK_DIR` / `[]` / `undefined` | 空值、不存在、缺 `package.json`、空逗号段均 exit 2 | n/a | 合法目录/标签写入 `manifest` | n/a（CLI 参数） | 修正参数后重跑 |
| `verifySkillReads` | `expectedSkills` 为空返回 `ok: true` | 非对象事件、坏 JSON 参数安全跳过且不放行 | `skill-catalog` 摘要不算已读 | `skill` / `SKILL.md` read / `skill-invocation` 且非错闭合才算 `1` | 按单 trial 事件流独立判定 | 下次 trial 独立重判 |
| `evaluateExplainTheNumber` | 无 `explainCheck` 跳过 | 坏工具参数不计入成功读取 | 仅读报错 `isError: true` 不计入 | 完整读取+数值+输入+来源+公式+口径才 `ok: true` | 按单 trial 事件流独立判定 | 下次 trial 独立重判 |

## Alternatives

- 直接在 `probes/eval/fixtures.ts` 和 `oracle.ts` 中加入 `organic` / `explain` 分支：会直接改变被哈希文件的 SHA-256，破坏 legacy `evalSetSha` 不变性，放弃。
- 在 `compareEvalRuns` 中允许 `organic` 和 `legacy` 通过 `evalSetSha` 差异间接拦住：不够显式，且未来若构造同 SHA 夹具仍会误混；改为显式 `track` + `pilot` 校验。
- 用 LLM Judge 评判 `explain-the-number`：违反 R-054，放弃。
- Promote to openspec/rejected/: no (local harness implementation; existing R-003/R-046/R-054 already cover the durable boundaries)

## Risks / Trade-offs

- 有机题面更自然且无喂题，真实有密钥模型下的通过率不可直接与旧 29 条对比；已通过独立 `evalSetSha` 与跨轨 `--compare` 阻断防止误混。
- 无密钥环境下无法实测有密钥 live 基线（如实记录在 `未执行的检查`）；`--ablate` 本身不自动剥离 pack 内容，仅记录标签并透传 `BIZSIM_EVAL_ABLATE` 隔离环境变量，实际 pack 消融需配合 `--pack-dir`。

## Migration Plan

none（旧轨、旧报告与现有调用方全部向后兼容）
