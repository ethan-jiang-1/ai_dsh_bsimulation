---
status: 已修
opened: 2026-11-30
severity: P2
fix: comparison-set-budget
review: skipped
reviewed: 2026-11-30
reviewer: skipped
review_note: backlog:prove-red: RED (not ok 1 - a decide writer with a lock-wait budget wider than the hold still lands exactly one row) then GREEN (same case passes). skip_specs test-infra change, skipped review per the matrix row; never presented as verified.
---

# BUG-330: concurrent set answers double-fail under full-suite load (comparison-set never adopted the deployable lock budget)

## 症状

`pnpm test` 全量（222 files 并行）中 `tests/lib/run/comparison-set.e2e.mjs :: concurrent set answers on one run stay serialized to exactly one row`
偶发红：两个并发 `bsim decide --type candidate_selection` 写者**都**以 code 2 失败
（`exactly one set answer lands: ["{\"code\":2}","{\"code\":2}"]`），行数为 0。单跑该套件 9/9 绿。
契约（该用例自身）：并发 set answer 恰好一行落账。违反 testing.md 的 reliability 规则与
BUG-322 的先例：**"单跑才绿"是缺陷，不是环境不稳**。

## 根因

已定性（BUG-322 的同一机制、另一处未扫尽的兄弟）。`tests/lib/run/comparison-set.e2e.mjs`
的并发对写者各自在子进程里 `spawnSync` 一个 `decide`，走 `withLock` 的**默认 2000ms**
等待预算；全量并行下第一个写者持锁时长被调度推过 2000ms，等待方超时 `run is locked`，
两个都失败。BUG-322 已把预算变成部署可调项（`BSIM_LOCK_WAIT_MS`，`src/lib/state.mjs` 的
`lockWaitMs()`）并加固了 `tests/cli/concurrency.e2e.mjs`，但 comparison-set 这处同类并发
用例从未采纳宽预算——每套件手工记预算的 per-entry 义务正是该修要删的副本。

- **触发**：全量并行负载使写者持锁超过默认预算。
- **机制**：并发对未传 `BSIM_LOCK_WAIT_MS`，等待方按 2000ms fail-fast 超时。
- **boundary**：默认 2000ms 的 fail-fast 契约不变（`tests/cli/concurrency.e2e.mjs` 的
  既有用例照绿）；恰一行落账的序列化语义不变；非法预算仍 fail-closed。
- **证伪**：给该对传宽预算后全量复跑，若仍双 code 2，则预算未达子进程或另有机制。

## 复现

1. `pnpm test`（全量并行）→ 偶发 `tests/lib/run/comparison-set.e2e.mjs :: concurrent set answers…` 红（本机 2026-11-30 实录 1 次：双 code 2）。
2. 单跑 `node --import ./checks/test/preload.mjs --test tests/lib/run/comparison-set.e2e.mjs` → 9/9 绿（负载放大条件）。
3. 确定性形态（BUG-322 同款）：持锁 2500ms + 默认预算 → 写者 `run is locked` 超时；预算 20000 → 落账成功。

## 本该红的检查

`none: this is a new face`——BUG-322 的修复只加固了发现它的那一个套件，没有面会盯着
"其他套件的并发用例是否采纳可部署预算"；本卡的永久回归补上这一面（decide 写者 × 宽预算）。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-322（同机制，已修——本卡是它的活兄弟扫尾，不是重修）

## 修好判据

- 永久回归: `tests/lib/run/comparison-set.e2e.mjs` :: a decide writer with a lock-wait budget wider than the hold still lands exactly one row
- boundary: 并发对恰一行落账不变；默认 2000ms fail-fast 契约不变；非法预算 fail-closed 不变；`tests/cli/concurrency.e2e.mjs` 既有用例照绿。

## 红绿证据

- 先红: 实现前 `node --import ./checks/test/preload.mjs --test --test-name-pattern "a decide writer with a lock-wait budget wider than the hold still lands exactly one row" tests/lib/run/comparison-set.e2e.mjs` → `not ok`（该用例尚不存在为红前的树无此防护；确定性红 = 反向补丁删掉用例内的宽预算 env 后，写者按默认 2000ms 对 2500ms 持锁超时）
- 后绿: 实现后同用例 pass；`pnpm test` 全量绿。
- 变异: `pnpm backlog:prove-red BUG-330-comparison-set-lock-budget-flake`（反向补丁见下）

```diff
diff --git a/tests/lib/run/comparison-set.e2e.mjs b/tests/lib/run/comparison-set.e2e.mjs
index abb8201d..7308117e 100644
--- a/tests/lib/run/comparison-set.e2e.mjs
+++ b/tests/lib/run/comparison-set.e2e.mjs
@@ -189,7 +189,7 @@ test('a decide writer with a lock-wait budget wider than the hold still lands ex
     holder.stdout.on('data', (chunk) => { out += chunk; if (out.includes('held')) resolve(); });
     holder.on('error', reject);
   });
-  const result = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2'], { BSIM_LOCK_WAIT_MS: '20000' });
+  const result = bsim(['decide', runDir, '--type', 'candidate_selection', '--option', 'select', '--candidates', 'C1,C2']);
   assert.equal(result.status, 0, `the wide-budget writer must survive the hold: ${result.stderr ?? ''}`);
   await new Promise((resolve, reject) => holder.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`holder exited ${code}`)))));
   assert.deepEqual(comparisonSet(runDir), ['C1', 'C2']);
```

## 修复关联

- fix: `comparison-set-budget`
- 系统路径: `tests/lib/run/comparison-set.e2e.mjs`（并发对传 `BSIM_LOCK_WAIT_MS: '20000'`；新增确定性用例 lock-holder 2500ms + 宽预算写者恰一行）
- 同类扫过: 全部并发 CLI 写者用例扫过——`tests/cli/concurrency.e2e.mjs` 已由 BUG-322 加固（宽预算 + 非法预算两用例），无第三处并发写者套件；真实部署的默认 2000ms fail-fast 契约不变。
