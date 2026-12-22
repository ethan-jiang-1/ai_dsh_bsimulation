---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-runner-integrity
---

# BUG-1057: mutants runner collapses spawn/crash errors to KILLED and silently ignores --flag=value or unknown flags

## 症状

In `checks/mutants/run.ts`:
1. Passing `--only=M1`, `--files=<path>`, or a typo flag `--record-baselin` produces `mode: 'all'`, `selected.length: 80`, `errors: []` — silently running the full mutant suite (or skipping baseline recording) instead of filtering or rejecting unknown flags.
2. In `spawnPassFail()` + `runPoolWorkers()`, child processes run with `stdio: 'ignore'` and `child.on('error', () => finish(false))`, which maps directly to `passed ? 'SURVIVED' : 'KILLED'`. Any missing Vitest binary, spawn failure, config crash, or TS transform/syntax error is silently reported as `KILLED`.

## 根因

- `flagValueOf()` looks up exact tokens with `argv.indexOf(flag)` and never parses `--flag=value` or rejects unrecognized CLI flags.
- `spawnPassFail()` returns a bare `boolean` (`code === 0`) without preserving spawn errors, signals, or exit distinction between test-assertion failure and runner/config failure. `runPoolWorkers()` treats every `false` as `KILLED`.

Boundary: valid space-separated flags (`--only M1`, `--files a,b`, `--changed-since ref`, `--record-baseline`, `--list`) and real Vitest assertion failures must continue working identically.

## 复现

Call `selectMutants` from `checks/mutants/run.ts`:
- `selectMutants(['--only=M1'])`
- `selectMutants(['--record-baselin'])`
- `selectMutants(['--files=packages/bizsim-pack/src/lib/document.ts'])`

Observed output:
```json
--only=M1 => {"mode":"all","count":80,"errors":[]}
--record-baselin => {"mode":"all","count":80,"errors":[]}
--files=doc.ts => {"mode":"all","count":80,"errors":[]}
```

Expected output: `--only=M1` and `--files=...` select the requested subset (or explicitly reject `=` syntax); `--record-baselin` fails with an unknown-flag error (`exit 2`). Spawn/config/crash failures in `spawnPassFail` report `INVALID`/runner error rather than `KILLED`.

## 本该红的检查

检查面：变异测试 runner 完整性（参数校验与失败归因）。`mutants` 测试仅传空格分隔的合法 flag 且未注入坏 Vitest 可执行文件或配置崩溃。

## 修复编组

- 编组: cluster
- 共同契约: 验证 runner/router 必须保真读取 git/子进程状态并把非测试失败与漏跑显式判红，不得截断路径、吞错伪造通过或遗留孤儿进程。
- 同组: BUG-1050, BUG-1057, BUG-1060
- 不并组: BUG-1049, BUG-1051..1056, BUG-1058, BUG-1059; BUG-1061

## 修好判据

- 永久回归: tests/checks/quality/mutants.test.ts :: selectMutants supports --flag=value and rejects unknown flags instead of running all
- 必须保持：`--changed-since` 无重命名检测（BUG-925）与既有 `baseline.json` 校验不变。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1057`（反向补丁待落修时填）

## 修复关联

- `checks/mutants/run.ts`
- `checks/mutants/lock.ts`
