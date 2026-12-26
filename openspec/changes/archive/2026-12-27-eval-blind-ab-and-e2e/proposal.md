# Proposal: eval-blind-ab-and-e2e

## Why

一期 Eval 缺乏针对「Schema 合法但可能胡说」的人类成对盲审 A/B 导出包（容易受 arm 名称、版本号、路径、顺序与同目录答案键污染，且无防篡改 verdict lock）；同时 `probes/eval/run.ts` 与 `probes/e2e/` 存在子进程未进独立进程组导致的孤儿泄漏、watchdog 直接 `process.exit` 跳过清理、`dsh-page.ts` 随机端口非原子分配、各脚本重复/硬编码单平台 Chrome 探测路径、以及 `workspaceChipError` 静默放行空/纯空白 chip 文本的漏口。触发：[2026-12-27-shape-evidence-harness](../../../_backlog/issues/2026-12-27-shape-evidence-harness.md) change 3/4 / AC2。

## 可观察断言

- 入口: `pnpm probe:eval -- --export-blind-ab <first.json> <second.json> --blind-out <dir> [--key-out <path>] [--seed <n>]`、`probes/e2e/runtime-hygiene.ts`、`probes/e2e/preflight.ts#workspaceChipError`
- 看到:
  - 盲审导出复用 `manifestParityErrors` 与严格 `caseId` 集合校验（不削弱 Wave 0 `--compare`），以固定种子 SHA-derived Mulberry32 PRNG 随机化 pair 顺序与 `slot_a`/`slot_b` 分配（同种子可复现，异种子变化）；
  - 审阅包（`blind-bundle.json`、`README.md`、`pairs/*.md`）经严格白名单裁剪并在落盘前通过 `scanBlindBundleForLeaks`（零 arm 标签、variant、packName/Version/Digest/Dir、ablate、gitSha、长哈希、semver 版本号、文件系统/harness 路径泄漏），一旦命中泄漏 fail closed 且不写任何文件；
  - `answer-key.json` 默认写到 `<blind-out>.key.json`（强制拒绝落在 `<blind-out>/` 内）且权限为 `0600`；`recordBlindVerdict` / `verifyBlindVerdictLock` 产出并校验防篡改 `blind-verdicts.lock.json`（同样拒绝落在 `<blind-out>/` 内、拒绝覆盖、任何篡改均失败）；
  - `probes/eval/run.ts` 与 `probes/e2e/{shared.ts,cdp-harness.ts,dom-replay.ts,dsh-page.ts,session.ts,page-replay.ts,cockpit-shot.ts}` 共用 `probes/e2e/runtime-hygiene.ts`：`spawnDetached`/`killProcessGroup`（POSIX 独立进程组 `-pid` 与 `SIGTERM`→`SIGKILL` 兜底；Windows `taskkill /PID <pid> /T /F` 清晰分支）、优雅 Abort watchdog（不再在定时器内裸调 `process.exit`）、`127.0.0.1:0` 原子多端口分配 `allocateFreePorts`（移除 `dsh-page.ts` 随机端口公式）、跨平台 `resolveChromeBin`；
  - `workspaceChipError` 对空字符串与纯空白 `chipText` fail closed 并返回清晰错误。
- 反例: 若将 `answer-key.json` 或 lock 写进 `<blind-out>/`、在试样文本注入 variant/version/digest/path、`recordBlindVerdict` 后篡改 bundle/tally、`workspaceChipError` 传 `""` / `"   "`、或在 `probes/eval/run.ts` watchdog 内调 `process.exit(1)`，对应检查均变红。

## What Changes

- 新增 `probes/eval/blind-ab.ts`（`buildBlindAbArtifacts`、`scanBlindBundleForLeaks`、`exportBlindAbBundle`、`recordBlindVerdict`、`verifyBlindVerdictLock`），并在 `probes/eval/stats.ts` 仅导出既有的 `manifestParityErrors` 供盲审导出复用（不改其任何判定逻辑）。
- 扩展 `probes/eval/run.ts` 接入 `--export-blind-ab`、`--blind-out`、`--key-out`、`--seed` 参数（非法/缺失 exit 2），将 `runDshSetup` 与 `launchWebServer` 切至 `spawnDetached`/`killProcessGroup`，并把 `--self-check` watchdog 改为 `AbortController` 优雅中止与清理后返回 exit 1（移除定时器内裸 `process.exit(1)` 及 `reportFatal` 内强退 `process.exit(1)`）。
- 新增零 `ws` 依赖共享模块 `probes/e2e/runtime-hygiene.ts`（`spawnDetached`、`killProcessGroup`、`isProcessGroupAlive`、`buildWindowsTaskkillArgs`、`allocateFreePort`/`allocateFreePorts`、`resolveChromeBin`），由 `probes/e2e/shared.ts` 与 `probes/e2e/cdp-harness.ts` 复用/再导出；更新 `dom-replay.ts`、`dsh-page.ts`、`session.ts`、`page-replay.ts`、`cockpit-shot.ts` 移除重复/硬编码单平台 Chrome 路径、随机端口计算、非 detached spawn 与 `cockpit-shot.ts` watchdog 裸 `process.exit(2)`。
- 收紧 `probes/e2e/preflight.ts#workspaceChipError`：保留 `null`/`undefined` 不可读 chip 返回 `null` 的既有契约，拒绝空串/纯空白 `chipText` 并报错。
- 新增 `tests/checks/eval/eval-blind-ab.test.ts` 与 `tests/checks/e2e/runtime-hygiene.test.ts`（含 100 次 detached 父+孙进程组回收压测、Windows fallback 验证、watchdog 退出与静态守卫、原子多端口分配、跨平台 Chrome 探测），并在 `tests/checks/e2e/e2e-preflight.test.ts` 补充空/空白 `workspaceChip` 拒绝用例。
- 同步 `probes/eval/README.md`、`probes/e2e/README.md` 与 `tests/checks/README.md`（`doc-maps` 对齐）。
- 明确不做：一期不做 LLM Judge（R-054），不把 Chrome/E2E 并入 `pnpm test`（R-046），不新增第 33 道门禁，不引入外部 schema 库（R-003），不碰 `vendor/dsh/` 与 `openspec/changes/eval-organic-and-explain/`，不削弱 Wave 0 `--compare` 校验。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/eval/blind-ab.ts`, `probes/eval/stats.ts`, `probes/eval/run.ts`, `probes/eval/README.md`, `probes/e2e/runtime-hygiene.ts`, `probes/e2e/shared.ts`, `probes/e2e/cdp-harness.ts`, `probes/e2e/dsh-page.ts`, `probes/e2e/dom-replay.ts`, `probes/e2e/session.ts`, `probes/e2e/page-replay.ts`, `probes/e2e/cockpit-shot.ts`, `probes/e2e/preflight.ts`, `probes/e2e/README.md`, `tests/checks/eval/eval-blind-ab.test.ts`, `tests/checks/e2e/runtime-hygiene.test.ts`, `tests/checks/e2e/e2e-preflight.test.ts`, `tests/checks/README.md`
- Compatibility: 旧 CLI 参数与 `probes/e2e/shared.ts` / `cdp-harness.ts` 导出签名全部向后兼容；`workspaceChipError` 仅将原先静默放行的 `""`/纯空白串改为报错（`null`/`undefined` 行为不变）。
- Acceptance: `tests/checks/eval/`, `tests/checks/e2e/`, `pnpm probe:eval -- --self-check`, `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-12-27-shape-evidence-harness`
- change_count: 4
- this_change: 3/4
- carried_issues: none
- why_this_many: 4 个独立证据面：Eval 自然轨与指标（`probes/eval`）、盲审与 E2E 卫生（`probes/e2e`）、测试/变异体减债（`tests/**`）、评审哈希绑定（`tools/checks`）——全部 `skip_specs`，落地面互不依赖
- not_split_because: 盲审导出 CLI 挂接 `probes/eval/run.ts`，与同文件及 `probes/e2e/` 共享的进程组/watchdog 清理卫生在一次变更内闭环验证
- landing_order: closeout-review-binding → eval-organic-and-explain → eval-blind-ab-and-e2e → repo-test-debt-and-mutants

## Change Focus

- primary owner: `probes/eval/blind-ab.ts`
- seam: tooling
- bounded question: 在不做 LLM Judge（R-054）且不把 Chrome 并入 `pnpm test`（R-046）的前提下，如何交付零泄漏可锁死的人类成对盲审 A/B 导出包，并消除 `probes/eval` / `probes/e2e` 的子进程孤儿、裸 watchdog `process.exit`、非原子端口、单平台 Chrome 硬编码与空 `workspaceChip` 漏口？
- adjacent contracts: `checks/gates/doc-maps.ts`（`probes/eval/README.md`、`probes/e2e/README.md`、`tests/checks/README.md` 文件表同步）、Wave 0 `--compare` parity 校验（复用 `manifestParityErrors`）
- evidence seam: `tests/checks/eval/eval-blind-ab.test.ts` + `tests/checks/e2e/runtime-hygiene.test.ts` + `tests/checks/e2e/e2e-preflight.test.ts` + `pnpm probe:eval -- --self-check`
- not in scope: 测试债与 0-mutant 补盲（change 4/4）、LLM Judge（R-054）、在 `pnpm test` 中运行 Chrome（R-046）、改动 `openspec/changes/eval-organic-and-explain/`
- triggered policies: none (repo-side `show` probe / harness tooling only; no product runtime or protected surface)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval/` + `probes/e2e/`
- discovery entry: `pnpm probe:eval -- --export-blind-ab` / `probes/e2e/runtime-hygiene.ts`
- earliest capture layer: `tests/checks/eval/eval-blind-ab.test.ts`, `tests/checks/e2e/runtime-hygiene.test.ts`
