# Design

## Context

- 归属平面：repo-side `show` 探针与确定性验证面（`probes/eval/`、`probes/e2e/`、`tests/checks/{eval,e2e}/`），不触及 `packages/bizsim-pack/` 或 `vendor/dsh/`。
- `probes/eval/run.ts` 此前直接 `spawn(...)`（非 detached）且 `stopServerChild` 仅 kill 单 PID；`--self-check` 的 `watchdog` 直接调 `process.exit(1)` 绕过 `finally` 清理；`runDshSetup` 使用阻塞式 `spawnSync`（最长 30s），会推迟事件循环上的 watchdog。
- `probes/e2e/dom-replay.ts` 直接 `spawn(chromeBin)` 且只用 `stopChrome` 杀单 PID；`probes/e2e/dsh-page.ts` 用 `3210 + Math.floor(Math.random() * 300)` / `9270 + ...` 随机挑端口；`cockpit-shot.ts` 硬编码 macOS Chrome 路径并在 watchdog 内调 `process.kill(-pid)` 与 `process.exit(2)`；`preflight.ts#workspaceChipError` 对 `""` / `"   "` 静默返回 `null`。
- Checked rejected: R-003 (no external schema library), R-046 (no Chrome in `pnpm test`), R-054 (no LLM Judge / eval never a blocking ship gate), R-061 (reuse existing tiered tooling).

## Goals / Non-Goals

- Goals:
  - 提供零泄漏、外置 `0600` 答案键、固定种子可复现、防篡改 verdict lock 的人类成对盲审 A/B 导出包（`probes/eval/blind-ab.ts` + `--export-blind-ab`）。
  - 统一 `probes/eval/run.ts` 与 `probes/e2e/` 的跨平台进程组回收、优雅 Abort watchdog、原子多端口 `127.0.0.1:0` 分配、跨平台 Chrome 探测与空 `workspaceChip` 拒绝。
- Non-Goals:
  - 一期不做 LLM Judge（R-054），不把 Chrome 放进 `pnpm test`（R-046），不新增第 33 道门禁，不改 `evalSetSha` 哈希输入文件（`fixtures.ts`/`oracle.ts`/`cases/`/`cases-organic/`）。

## Decisions

1. **白名单构建 + 落盘前泄漏扫描 + 外置密钥**：`buildBlindAbArtifacts` 不展开任何 `manifest` 或原始 `trial` 对象，只拷贝审阅所需的安全统计与文本字段（不写 `transcript`、`packName`、`packVersion`、`packDigest`、`packDir`、`variant`、`ablate`、`gitSha`、`timestamp`、`seed`、`provider`、`modelSnapshotId`、`evalSetSha`）。`bundleSha256` 只写入外置 `answer-key.json`，使 `blind-bundle.json` 不含长 hex 摘要。落盘前对 `blind-bundle.json`、`README.md` 与全部 `pairs/*.md` 跑 `scanBlindBundleForLeaks`；任何命中（arm 词、manifest 衍生禁词、semver、40/64-hex digest、路径前缀）均 fail closed 且不创建目录或密钥文件。
2. **复用 `manifestParityErrors` 保持 Wave 0 零漂移**：在 `probes/eval/stats.ts` 仅增加 `export` 关键字，供 `blind-ab.ts` 与 `compareEvalRuns` 共享同一套 `(modelSnapshotId, provider, evalSetSha, cacheEnabled, track, pilot)` 校验。
3. **固定种子与防篡改 Verdict Lock**：PRNG 使用 `sha256(`${seed}:${label}`).readUInt32BE(0)` 播种的 Mulberry32，使相邻种子完全去相关，同一 `seed` 字节级可复现。`answer-key.json` 与 `blind-verdicts.lock.json` 均强制 `assertOutsideBundleDir` + mode `0600`；`recordBlindVerdict` 拒绝覆盖已有锁并校验 `bundleSha256`，`verifyBlindVerdictLock` 重算 `bundleSha256`、`keySha256`、`lockDigest` 以及逐条 `resolvedWinner` 与 `tally`。
4. **零 `ws` 依赖 `probes/e2e/runtime-hygiene.ts`**：将进程组清理、端口分配与 Chrome 探测抽出，避免 `probes/eval/run.ts` 传递引入 `ws`；`shared.ts` 与 `cdp-harness.ts` 直接复用/再导出，保持既有调用方兼容。POSIX 上 `spawnDetached` 用 `detached: true` 并登记 `WeakSet`，`killProcessGroup` 通过 `-pid` 发 `SIGTERM` 并在进程未退或 `isProcessGroupAlive(pid)` 仍为真时升级 `SIGKILL` 并等待整组消亡；Windows 上 `detached: false` + `windowsHide: true` 并调用 `taskkill /PID <pid> /T /F`（由 `buildWindowsTaskkillArgs` 固化）。
5. **优雅 Abort Watchdog**：`probes/eval/run.ts` 将 `runDshSetup` 改为基于 `spawnDetached`/`killProcessGroup` 的异步函数，并把 `AbortSignal` 贯通到 `runSelfCheck`、`runDshReplaySmoke`、`runWebProfileTurn` 与 `waitForTokenUrl`；定时器触发只 `abort` 并记录 `timedOut = true`，使 `finally` 回收子进程组后由 `main()` 返回 exit 1。`cockpit-shot.ts` 同样用 `AbortController` + `await stopAll()` + `process.exitCode = 2` 取代定时器内裸 `process.exit(2)`。
6. **原子多端口分配与跨平台 Chrome**：`allocateFreePorts(count)` 同时持有 `count` 个 `127.0.0.1:0` 监听 socket 后统一关闭返回，保证 `dsh-page.ts`/`session.ts`/`page-replay.ts`/`cockpit-shot.ts` 默认分配互不冲突的临时端口；`resolveChromeBin` 依次支持显式参数、`CHROME_PATH`、`CHROME_BIN` 及 macOS/Windows/Linux 标准路径回退。
7. **空 `workspaceChip` fail closed**：`workspaceChipError` 保留 `null`/`undefined`（无法读取 chip）返回 `null` 的既有测试契约，对空串 `""` 与纯空白串返回 `workspace chip is empty` 错误。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `scanBlindBundleForLeaks` | 空禁词表仍扫 arm 词/semver/digest/path | 无效文本跳过或命中 | 历史包缺 `variant` 不影响扫描 | 新 arm `variant`/`packDigest`/`ablate` 全部入禁词 | n/a | 移除泄漏源后重新导出 |
| `assertOutsideBundleDir` | `keyOut` 默认 `<blind-out>.key.json` | 指向 `<blind-out>` 自身或子路径即抛错 | n/a | 外置路径且 mode `0600` | n/a | 改传包外路径后重试 |
| `verifyBlindVerdictLock` | 必传三路径 | 缺 `lockDigest`/坏行/坏 winner 抛错 | 无法通过新锁验旧缺字段文件 | 重算 `bundleSha256`/`keySha256`/`lockDigest`/`tally` | 不可覆盖既有锁文件 | 生成新锁须先另存新路径 |
| `killProcessGroup` | `graceMs=3000` | `null`/`pid<=1` 安全跳过 | 仅通过 `WeakSet` 判已退出 detached 组 | POSIX `-pid` `SIGTERM→SIGKILL`；Windows `taskkill /PID /T /F` | 每次 spawn 独立 pgid | 幂等可重复调用 |
| `workspaceChipError` | `null`/`undefined` 返回 `null` | `""` / 纯空白报错 | `case-a` vs `case-b` 报错 | `basename` 相等放行 | n/a | 切换正确工作区后重判 |

## Alternatives

- 在 `probes/eval/run.ts` 直接导入 `probes/e2e/shared.ts`：会把 `ws` 传递带入无浏览器 Eval CLI，改为零依赖 `probes/e2e/runtime-hygiene.ts`。
- 在 `blind-bundle.json` 内嵌入 `bundleSha256`：会触发通用 64-hex digest 泄漏扫描且引入自指哈希复杂度；改为只保存在外置 `answer-key.json`。
- 把 `workspaceChipError(ws, null)` 也改为报错：会破坏既有 `e2e-preflight.test.ts` 对“chip 节点不可读”的契约，保留 `null`/`undefined` 放行，仅对空串和纯空白字符串 fail closed。
- Promote to openspec/rejected/: no (existing R-003/R-046/R-054 already cover the durable boundaries)

## Risks / Trade-offs

- Windows 的 `taskkill /PID <pid> /T /F` 在 macOS 开发机上只能通过注入 hook 验证参数与分支，实际 Windows CI 仍需依赖既有 Windows canary 观察。
- `allocateFreePorts` 关闭监听 socket 与子进程绑定之间仍存在极小 TOCTOU 窗口（但 `dsh` / `Chrome` 在无显式端口时已支持 `--port 0`；对 `probes/e2e/{dsh-page,session,page-replay,cockpit-shot}` 等要求传数字端口给外部发现的驱动，这是最稳妥的跨脚本方案）。

## Migration Plan

none（纯增量能力与探针卫生改进，向后兼容所有既有 CLI 与测试调用）
