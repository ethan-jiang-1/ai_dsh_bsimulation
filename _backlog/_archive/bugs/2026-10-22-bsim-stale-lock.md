# Bug: a stale `.bsim.lock` blocks every later command

> 立卡: 2026-10-22 | 状态: 已修 | 类型: Bug | 严重级别: 中 | 毕业门: 已过 | 可关闭: 否

## 症状

When a `bsim` process dies hard (SIGKILL, crash) between taking `.bsim.lock`
and releasing it, the lock file stays. Every later command on that run bundle
then spins for the full 2s deadline and fails with "run is locked by another
bsim process" — even though no process holds the lock (`src/lib/state.mjs`
`withLock`, lines 128-152). The failure is loud and names the path (good), but
it is a false positive: the named pid is dead.

## 根因

`withLock` treats any existing lock file as a live writer. It never checks the
pid it recorded. Liveness is one `process.kill(pid, 0)` away.

## 复现

1. `bsim init <run> --bp tests/fixtures/bp/sample.md --type quick_review`
2. `printf '999999' > <run>/.bsim.lock` (a pid that does not exist)
3. `bsim decide <run> --type frame_run --option confirm` → waits ~2s, then
   fails with "run is locked by another bsim process".

Found by the fresh-agent sweep, dimension 2 (deep-code finding).

## 修好判据

- A lock whose recorded pid is dead (or garbage) is reclaimed: the next
  command proceeds normally instead of timing out.
- A lock held by a live process still fails loud after the deadline (the
  serialization contract is unchanged).
- An unreadable lock file is left to the existing deadline path (conservative:
  never delete what cannot be proven stale).
- Red tests first: dead pid → proceeds; live pid (a real sleeping child) →
  still throws naming the lock.

## 修复关联

- fix: direct implementation in `src/lib/state.mjs` (0-change: the lock is
  below the contract line; no spec governs lock files)

## Change map

- change_count: 0
- changes: none
- why_this_many: implementation robustness only; no observable contract in any
  `openspec/specs/` capability changes (a live-writer conflict still fails
  loud, exactly as before)
- not_split_because: n/a (zero changes)
- landing_order: n/a

## 落地关联

- fix landed directly with red tests in `tests/lib/state.test.mjs`
  (2026-10-22)
