---
status: 已修
opened: 2026-11-21
severity: P2
fix: test-port-isolation
review: skipped
reviewed: 2026-11-22
review_note: test-only; node tools/backlog:prove-red BUG-189-test-suite-port-3132-collision RED then GREEN after regenerating the fix-only patch; independent review also required a busy-port boundary case, added and passing; full-suite green deferred to Wave 5 because a concurrent openspec/AGENTS.md edit owns the one remaining doc-contract failure
---

# BUG-189: The full test suite fails when the dev GUI occupies port 3132

## 症状

按 [63-dev-environment](../../docs/guides/63-dev-environment.md) 正常启动 dev GUI（默认
3132）后，运行完整 `pnpm test`，`tests/cli/setup.e2e.mjs` 有一条确定性失败：

```text
test at tests/cli/setup.e2e.mjs:505:1
✖ the doctor command setup prints for a no-workspace setup exits 0
  AssertionError: ... PASS ... WARN workspace: no workspace recorded; pass --workspace <dir> to check one
  FAIL port: 3132 is in use
  doctor: FAIL (1 warning(s))
  1 !== 0
```

`node checks/test/run.mjs --all` 的结果是 180 files、1550 tests、1549 pass / 1 fail；
这条失败与产品改动无关，是测试自己把“3132 空闲”当成前提。同一轮里所有显式传
`--no-port` 的 doctor 测试都过。

## 根因

触发：dev GUI 占据 3132（本仓 agent 日常态；`tools/dev/gui.sh` 冷启动默认 3132）。
机制：`tests/cli/setup.e2e.mjs` 的 “the doctor command setup prints for a no-workspace
setup exits 0” 先跑 `bsim setup --home <tmp> --dsh <fake>`，从 stdout 抓出
`bsim doctor …` 这一行，再原样执行。setup 在没有 `--no-port` 时把默认端口 3132 写进
打印的 doctor 命令；doctor 的 `port` 检查看到 3132 被占，判 FAIL 并以 1 退出。
测试没有给这条“打印出来的命令”加 `--no-port`，也没有把端口忙碌当成环境前提。
owner：`tests/cli/setup.e2e.mjs` 该 case（以及 `setup` 打印 doctor 命令时对默认端口的
选择）；不是 `doctor` 的 port 判定本身——端口被占报 FAIL 是正确行为。
boundary：显式 `--no-port` 的 doctor 仍不查端口；真正空闲/忙碌的端口判定不变；
setup 的打印命令要能直接运行且不依赖宿主机 3132 空闲。

## 复现

```sh
bash tools/dev/gui.sh --json          # 3132 被占
node --test --test-name-pattern="the doctor command setup prints for a no-workspace setup exits 0" tests/cli/setup.e2e.mjs
# 或
node checks/test/run.mjs --all
```

Observed：1 fail，`FAIL port: 3132 is in use`。
Expected：该 case 通过（环境端口忙碌不应让“no-workspace setup”失败），或者测试显式
声明它需要 3132 空闲并在占用时 skip（可见 skip）。

停掉 dev GUI 后同一 case 通过，说明不是产品回归。

## 本该红的检查

这是测试自身的隔离缺口：`tests/cli/setup.e2e.mjs` 其它 doctor case 都显式
`--no-port`，唯独“把 setup 打印的命令原样执行”这条没有；测试运行器的 preload 也
没有为 e2e 测试预留/声明 3132。`pnpm verify:fast` 不含 `pnpm test`，所以这个冲突
只在完整测试或 pre-push 时暴露。

## 修复编组

- 编组: solo
- 共同契约: a test that executes a printed command owns the command's environment assumptions; a shared default port is not one.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `the doctor command setup prints for a no-workspace setup exits 0`
  在 3132 被占时仍通过。测试自己持有/确认 3132 忙碌（先 `net.createServer().listen(3132, '127.0.0.1')`；
  若 `EADDRINUSE` 则环境已经满足），再把抓出的 doctor 命令追加 `--no-port` 后执行。
  反向补丁只删掉这个追加；因测试仍占着 3132，RED 是确定的，不依赖宿主机是否恰好空闲。
- boundary: 显式端口检查的 doctor case 仍按端口占用返回 FAIL；`--no-port` 行为不变；
  setup 打印的命令本身不改（产品行为不动）。

## 红绿证据

- 先红: `node --test --test-name-pattern="the doctor command setup prints for a no-workspace setup exits 0" tests/cli/setup.e2e.mjs` at `909a243` (test holds 3132, no `--no-port`): `FAIL port: 3132 is in use`, `1 !== 0`.
- 后绿: same command after `doctorArgs.push('--no-port')`: 1 pass, 0 fail.
- 变异: `pnpm backlog:prove-red BUG-189-test-suite-port-3132-collision`（等价 `node tools/backlog/prove-red.mjs ...`）: `RED (not ok 1 - the doctor command setup prints for a no-workspace setup exits 0)` then `GREEN (tests/cli/setup.e2e.mjs :: ...)`.
- boundary: while the test holds 3132, `doctor` without `--no-port` exits 1 with `FAIL port: 3132 is in use`; the explicit port check is covered by its own case, not just a comment.

```diff
diff --git b/tests/cli/setup.e2e.mjs a/tests/cli/setup.e2e.mjs
index e34da61..98c4d13 100644
--- b/tests/cli/setup.e2e.mjs
+++ a/tests/cli/setup.e2e.mjs
@@ -536,11 +536,7 @@ test('the doctor command setup prints for a no-workspace setup exits 0', async (
     const printed = setup.stdout.split('\n').find((line) => line.startsWith('bsim doctor'));
     assert.ok(printed, 'setup prints the verification command');
     const doctorArgs = printed.split(' ').slice(1).map((arg) => arg.replace(/^'|'$/g, '').replace(/'\\''/g, "'"));
-    // This test owns the busy port above; the printed command's port check is
-    // covered by the explicit boundary case below, so run it with that check skipped.
-    doctorArgs.push('--no-port');
     const doctor = bsim(doctorArgs, { DSH_HOME: '', BSIM_WORKSPACE: '' });
     assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
-    assert.doesNotMatch(printed, /--no-port/, 'the printed command must keep its own port check');
   });
 });
```

## 修复关联

- owner: `tests/cli/setup.e2e.mjs`（该 case）
- 相邻: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`（打印 doctor 命令）
- 运行器: `checks/test/run.mjs`（没有声明 e2e 的宿主机端口前提）
- 本地证据: `runtime/reports/test/`（gitignored）
