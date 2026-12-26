# Tasks

## 1. Implementation

- [x] 1.1 Create `probes/eval/blind-ab.ts` (`buildBlindAbArtifacts`, `scanBlindBundleForLeaks`, `exportBlindAbBundle`, `recordBlindVerdict`, `verifyBlindVerdictLock`) with allowlist anonymization, seeded SHA-derived Mulberry32 shuffling, external mode-`0600` answer key, and tamper-evident verdict lock; export existing `manifestParityErrors` from `probes/eval/stats.ts`
- [x] 1.2 Wire `--export-blind-ab`, `--blind-out`, `--key-out`, and `--seed` in `probes/eval/run.ts` (exit 2 on invalid/missing args), switch `runDshSetup` and `launchWebServer` to `spawnDetached`/`killProcessGroup`, and replace watchdog raw `process.exit(1)` with `AbortController` graceful shutdown returning exit 1
- [x] 1.3 Create zero-`ws` `probes/e2e/runtime-hygiene.ts` (`spawnDetached`, `killProcessGroup`, `isProcessGroupAlive`, `buildWindowsTaskkillArgs`, `allocateFreePort`/`allocateFreePorts`, `isLoopbackPortFree`, `resolveProbePorts`, `resolveChromeBin`); reuse across `probes/e2e/{shared,cdp-harness,dom-replay,dsh-page,session,page-replay,cockpit-shot}.ts` and replace `cockpit-shot.ts` watchdog raw `process.exit(2)`
- [x] 1.4 Tighten `probes/e2e/preflight.ts#workspaceChipError` to reject empty/whitespace-only `chipText` cleanly while preserving `null`/`undefined` behavior
- [x] 1.5 Add deterministic tests in `tests/checks/eval/eval-blind-ab.test.ts` and `tests/checks/e2e/runtime-hygiene.test.ts`, extend `tests/checks/e2e/e2e-preflight.test.ts`, and sync `probes/eval/README.md`, `probes/e2e/README.md`, and `tests/checks/README.md` (`doc-maps`)

## 2. Sighting & Validation

- [x] 2.1 Real entry: `pnpm exec vitest run tests/checks/eval/ tests/checks/e2e/` and `pnpm probe:eval -- --self-check`
- [x] 2.2 Falsifier: verify blind-ab leak scanner catches all 5 leak classes, external-path/parity/tamper guards fail closed, 100-iteration detached parent+grandchild stress test leaves 0 orphans, watchdog exits 1 cleanly without raw `process.exit`, and empty/whitespace `workspaceChip` fails closed
- [ ] Final verification & archive on master

## Delivery Record

- 外部行为: 新增人类成对盲审 A/B 导出包（`--export-blind-ab`、零泄漏扫描、固定种子随机化、包外 mode-`0600` 答案键与防篡改 `blind-verdicts.lock.json`），统一 `probes/eval/run.ts` 与 `probes/e2e/` 的跨平台进程组清理（POSIX `-pid` `SIGTERM→SIGKILL` / Windows `taskkill /PID /T /F`）、优雅 Abort watchdog、原子 `127.0.0.1:0` 多端口分配与跨平台 Chrome 探测，并让空/纯空白 `workspaceChip` fail closed
- 影响面: `probes/e2e/README.md`, `probes/e2e/cdp-harness.ts`, `probes/e2e/cockpit-shot.ts`, `probes/e2e/dom-replay.ts`, `probes/e2e/dsh-page.ts`, `probes/e2e/page-replay.ts`, `probes/e2e/preflight.ts`, `probes/e2e/runtime-hygiene.ts`, `probes/e2e/session.ts`, `probes/e2e/shared.ts`, `probes/eval/README.md`, `probes/eval/blind-ab.ts`, `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/README.md`, `tests/checks/e2e/e2e-preflight.test.ts`, `tests/checks/e2e/runtime-hygiene.test.ts`, `tests/checks/eval/eval-blind-ab.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: tooling drift — arm identity leakage in blind review packets, orphaned detached child/grandchild processes on timeout, raw `process.exit` watchdogs skipping cleanup, non-atomic random port picks, single-OS Chrome hardcoding, silent empty `workspaceChip`
- 选层理由: `tests/checks/eval/` 与 `tests/checks/e2e/` 直接验证真实导出/锁定 CLI、真实 detached 父+孙进程组回收、真实 watchdog 退出路径、原子端口绑定与预检守卫，无需模型密钥或 Chrome（R-046/R-054）
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/checks/eval/ tests/checks/e2e/` PASS (17 files, 96 tests); `pnpm probe:eval -- --self-check` PASS (29 slices, 8 categories, track=legacy, evalSetSha=379e291b98cb, replay=dsh-web-replay events=24 turns=1); after `isLoopbackPortFree` dedup refactor in `runtime-hygiene.ts`: `pnpm exec vitest run tests/checks/e2e/runtime-hygiene.test.ts` PASS (5 tests, 4.16s); `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm verify:fast` PASS (30 gates; after rebuilding gitignored `packages/bizsim-pack/lib/client.js` via `pnpm build:client`); `pnpm openspec:check` PASS
- 证据坐标: `tests/checks/eval/eval-blind-ab.test.ts`, `tests/checks/e2e/runtime-hygiene.test.ts`, `tests/checks/e2e/e2e-preflight.test.ts`
- 先红检查: (1) 首次导出 `first.json` 时 `scanBlindBundleForLeaks` 真实报红命中 `pairs/pair-*.md` 的 `first-attempt rate`（已改为 `initial attempt rate` 后转绿）；(2) `eval-blind-ab.test.ts` 对 6 类注入泄漏（`arm-label`/`forbidden-token`/`version`/`digest`/`path`）、包内 `keyOut`/`lockPath`、跨轨 parity、泄漏试样文本及篡改 `lockDigest`/`bundle` 逐项验证 fail-closed；(3) `runtime-hygiene.test.ts` 对含忽略 `SIGTERM` 孙进程（`i % 25 === 0`）的 100 次压测与 1ms watchdog 超时退出验证转绿
- 未执行的检查: Windows 实机 `taskkill /T /F`（macOS 上仅经注入 hook 验证参数与分支）、真实 Chrome/DSH E2E 页面探测（R-046 不进 `pnpm test`）、全量 `pnpm test` 与 `pnpm verify:closeout`（按隔离 worktree 约束留给 master 终验与归档）
- 删除项: 删除 `probes/e2e/cdp-harness.ts`/`session.ts`/`page-replay.ts`/`dom-replay.ts`/`cockpit-shot.ts` 中重复或硬编码的 Chrome 路径、`dsh-page.ts` 中 `Math.random() * 300` 端口公式、`probes/eval/run.ts` 中非 detached `spawn` 与阻塞 `spawnSync` setup、`probes/eval/run.ts` 与 `probes/e2e/cockpit-shot.ts` watchdog 中的裸 `process.exit`、`probes/e2e/shared.ts` 中重复的 `stopChrome`/`portFree` 实现
- 归属文件: `probes/e2e/README.md`, `probes/e2e/cdp-harness.ts`, `probes/e2e/cockpit-shot.ts`, `probes/e2e/dom-replay.ts`, `probes/e2e/dsh-page.ts`, `probes/e2e/page-replay.ts`, `probes/e2e/preflight.ts`, `probes/e2e/runtime-hygiene.ts`, `probes/e2e/session.ts`, `probes/e2e/shared.ts`, `probes/eval/README.md`, `probes/eval/blind-ab.ts`, `probes/eval/run.ts`, `probes/eval/stats.ts`, `tests/checks/README.md`, `tests/checks/e2e/e2e-preflight.test.ts`, `tests/checks/e2e/runtime-hygiene.test.ts`, `tests/checks/eval/eval-blind-ab.test.ts`

## Deviation Register

- none: scoped strictly to `eval-blind-ab-and-e2e` (issue change 3/4); `vendor/dsh/`, `openspec/changes/eval-organic-and-explain/`, `fixtures.ts`, `oracle.ts`, `cases/`, `cases-organic/`, and Wave 0 `--compare` predicates left untouched
