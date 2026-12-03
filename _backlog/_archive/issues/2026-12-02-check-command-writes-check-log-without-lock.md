---
status: 已结
opened: 2026-12-02
type: Task
review: agent
reviewed: 2026-12-03
reviewer: subagent:39b54930-1330-47eb-a0e5-9667fb86d412
review_note: APPROVE by independent subagent; failing check acquires withLock for logs/checks.md while passing stays lock-free; cli.mjs & run-state.md updated; 68/68 tests + verify:fast pass.
---

# Issue: bsim check writes logs/checks.md without the lock, contradicting 'Checkers are read-only'

## 问题与期望结果

**问题**。`bsim --help` 最后一行写 "The CLI is the only writer of state.json. Checkers are read-only."，但 `bsim check` 会写 `logs/checks.md`（每次一条 audit row），并且**不取 `.bsim.lock`**：另一进程持锁时 `bsim check --gate structure` 仍 exit 0，`logs/checks.md` 从 1 行变 2 行。

单行 `O_APPEND` 不会撕裂文件，伤害低；但"写入者集合 ≠ 锁受限集合"正是 BUG-344（archive 不持锁）的同源缺口：产品对外声称的写入边界与实际的写入集合不一致。

**期望结果**（二选一，由修复时决定）：

- 让 `check` 在写 audit row 时取锁（与其它 writer 同一预算与错误文案），并把 help 的 "Checkers are read-only" 改成准确表述（"checkers never write state.json; gate rows go to logs/checks.md under the lock"）；或
- 让 `check` 默认只读、`--record` 才写 audit row，使文案与行为一致。

## 当前情况

- 证据：`runtime/explore/c6-2026-12-02/evidence/lock-budget/lock-budget.json` → `partialWrites`（另一进程持锁期间 `logs/checks.md` 1→2 行，exit 0）。
- owner 初判：`packages/bizsim-pack/src/lib/ledger.mjs::appendCheckLog` + `scripts/bsim/commands/check.mjs`。
- 成文出处：`packages/bizsim-pack/scripts/bsim/cli.mjs:33` 的 `"Checkers are read-only."`；`AGENTS.md` 的 "One state writer" 只说 `state.json` 归 `bsim`。
- 最新基线注：`withLock` 原子抢占（`BUG-385`）与其余全部写者（`archive`/`restore`/`purge`/`research`/`advance`/`accept-pack`/`block`，`BUG-358/360/384/386/388/389`）均已在 2026-12-03 加锁收口；当前 `bsim check` 失败追加 `logs/checks.md` 是全库唯一仍未持 `.bsim.lock` 的 run 文件写入路径。

## 未决问题

1. 已裁定：`logs/checks.md` 不算 `state.json`，但属于受控 run 产物；`bsim check` 仅在失败写 audit row 时通过 `withLock` 取锁（复用 `state.mjs` 同一 `BSIM_LOCK_WAIT_MS` 预算与可读报错），通过时保持只读无锁；同步修正 `cli.mjs` 与 `docs/architecture/run-state.md` 文案。

## 下一步

- [x] 通过 OpenSpec change `check-log-lock-and-help` 落地取锁、文案对齐、spec 增量与并发/help 测试，并走独立 subagent 审查后结卡归档。

## 方案与取舍

- **选择：失败写 row 时走 `withLock`，通过时保持无锁，并修正 help/docs 表述**。理由：既保住了 CHARTER §5“每次失败留痕”与通过路径的零锁开销，又消除了全库最后一个未持 `.bsim.lock` 的 run 写入面。
- **不选：把 check 改成完全只读或通过时也取锁**。去掉审计行会削弱证据链，通过路径取锁会引入不必要等待面。

## 验收标准

- AC1：`bsim --help` 与 `docs/architecture/run-state.md` 准确声明“`state.json` 唯一写手；失败 check 持锁写 `logs/checks.md`”，且有测试断言。
- AC2：持锁并发下，失败的 `bsim check` 要么在预算内等待取锁并完整写一行 `logs/checks.md`，要么在超时后输出与其它 writer 同级的可读锁错误且不写残行（`tests/cli/concurrency.e2e.mjs`）；通过的 `bsim check` 在持锁期间仍可直接 exit 0 不写盘。

## Change map
- change_count: 1
- changes: check-log-lock-and-help
- why_this_many: 单一能力 `run/gates`（`bsim check evaluates one named gate and audits failures`）的契约与实现对齐。
- not_split_because: `check.mjs` 失败路径加锁与 `cli.mjs` 诚实文案同属 `bsim check` 写入面契约。
- landing_order: check-log-lock-and-help

## 落地关联

- change: `check-log-lock-and-help` (archived 2026-12-03)
- AC1: `tests/cli/surface.e2e.mjs` (`help lists every command`: `bsim --help` & `docs/architecture/run-state.md` align on `state.json` single writer and locked `logs/checks.md` append)
- AC2: `tests/cli/concurrency.e2e.mjs` (`failing bsim check acquires writer lock for logs/checks.md while passing check stays lock-free`: wait/serialize + timeout error without partial write + passing check lock-free)
