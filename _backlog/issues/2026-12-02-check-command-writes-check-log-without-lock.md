---
status: 推敲中
opened: 2026-12-02
type: Task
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

1. audit row 是否算"state"？如果算，check 应取锁；如果不算，help 文案要改到"不写 state.json，但写 checks.md"。
2. 取锁后 `check` 的失败语义（等待预算、超时文案）是否要复用 archive 的可读文案。

## 下一步

- [ ] 人确认上面二选一的取向（决定是改行为还是改文案）。
- [ ] 若改行为：写红测（持锁时 check 必须等待或可读拒绝），按 bug-fix 流程落到 `tests/lib/` 的 spec 层。

## 方案与取舍

- **选择：先改文案、再决定行为**。理由是当前伤害上限低（单行 append 不撕裂），先把"声称的边界"写诚实；行为改动（取锁）会引入新的等待面，需要单独评估。
- **不选：把 check 改成完全只读**。原因是 `logs/checks.md` 是 CHARTER §5 "每次失败留痕"的载体，去掉会削弱证据链。

## 验收标准

- AC1：`bsim --help` 与 `docs/` 对 `check` 写入面的描述与实际行为一致（有测试断言）。
- AC2：若选择取锁，持锁并发下 `bsim check` 要么等待成功、要么给出与 archive 同级的可读拒绝，`logs/checks.md` 不出现半行。
