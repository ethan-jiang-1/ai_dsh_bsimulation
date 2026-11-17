---
status: 已修
opened: 2026-11-18
severity: P2
fix: retired-resolver-tests
review: agent
reviewed: 2026-11-18
reviewer: subagent:bf1d3493-28c8-4e33-92c6-ebd97baa4a81
review_note: backlog:prove-red BUG-119 RED then GREEN (not ok 1 - dshInvocation distinguishes ts, mjs, and a bare command); the portability hunk's old assertions were run red directly (both tests failed in the buggy state); pnpm test 174 files green; verify:fast PASS
---

# BUG-119: two tests still assert the retired resolver branches

## 症状

`run-cli-identity` 退役了 `REPO_FALLBACK` 分支、去掉了 `.ts` 的 `tsx/esm` 启动，并让
`--which` 用 `INSTALLED_PACK` 表示 profile 安装包。独立评审只发现了
`tests/cli/resolver.e2e.mjs`；完整 `pnpm test` 还红了两个文件：

- `tests/cli/env.spec.mjs` :: `dshInvocation distinguishes ts, mjs, and a bare command`
  ——仍断言 `.ts` 返回 `{ file: node, args: ['--import','tsx/esm', …] }`，而
  `dshInvocation` 现在按契约抛错（"a .ts source CLI needs a TypeScript loader…"）。
- `tests/lib/case/portability.e2e.mjs` :: `the run-local resolver finds the repo pack
  three levels up` ——仍在临时树里放 `packages/bizsim-pack` 软链，断言 `bin/bsim` 与
  `bin/bsim.mjs` 都能解析到它；现在两者都应 exit 127 并给出安装指引（这正是
  BUG-112 的修好判据）。

两处都是"测试编码了已退役的行为"，不是产品缺陷；但它们让完整套件红，等于分支不绿，
且下一个人会以为 repo fallback 还在。

## 根因

Trigger：`pnpm test`（spec + e2e lanes）。Mechanism：契约变更时只更新了新的 resolver
e2e，没有扫"断言同一行为"的其它测试；`pnpm verify:fast` 不跑测试，所以本地短门禁看不
出来。Owner：`tests/cli/env.spec.mjs`、`tests/lib/case/portability.e2e.mjs`。

Boundary：不改变产品代码；只把断言改成新契约（`.ts` 抛错；repo-shaped 树不再解析，两个
resolver 都 exit 127 且报安装指引）。Falsifier：把测试改回旧断言，它们又红。

## 复现

```sh
pnpm test                                   # the two failures above
node --test --test-name-pattern="dshInvocation distinguishes" tests/cli/env.spec.mjs
node --test --test-name-pattern="the run-local resolver finds the repo pack" tests/lib/case/portability.e2e.mjs
```

Observed：两者 red；Expected：绿，且断言新契约。

## 本该红的检查

`pnpm test` 的红面已经存在；缺的是"契约退役时全量扫一遍断言"的动作，以及 fast gate
不跑测试这件事的显式记录。

## 修复编组

- 编组: solo
- 不并组: BUG-112/113/114 是产品契约（已归档）；本卡是测试跟随契约。

## 修好判据

- 永久回归: `tests/cli/env.spec.mjs` :: `dshInvocation distinguishes ts, mjs, and a bare command`
- 永久回归: `tests/lib/case/portability.e2e.mjs` :: `a repository-shaped pack above the workspace is not a resolver branch`
- 全量: `pnpm test` 全绿（174 files）。
  变异：把断言改回旧契约，两者又红（反向补丁）。

## 红绿证据

- 先红: `node --test --test-name-pattern="dshInvocation distinguishes" tests/cli/env.spec.mjs` 与 `node --test --test-name-pattern="a repository-shaped pack above the workspace" tests/lib/case/portability.e2e.mjs` -> 两个都 not ok（旧断言：tsx 调用、repo fallback status 0）
- 后绿: 同一对命令 -> pass；`pnpm test` 174 files 全绿
- 变异: `pnpm backlog:prove-red BUG-119-retired-resolver-tests`（反向补丁保留测试名、恢复旧断言，见下）

```diff
diff --git a/tests/cli/env.spec.mjs b/tests/cli/env.spec.mjs
index 35cd6c0..ecfcdc0 100644
--- a/tests/cli/env.spec.mjs
+++ b/tests/cli/env.spec.mjs
@@ -134,8 +134,8 @@ test('removeSetup removes one profile, all profiles, or reports nothing', () =>
 });
 
 test('dshInvocation distinguishes ts, mjs, and a bare command', () => {
-  // The pack ships no TypeScript loader: a .ts source CLI is refused, not guessed at.
-  assert.throws(() => dshInvocation({ dsh: 'dsh.ts' }), /TypeScript loader.*dsh\.ts/s);
+  assert.equal(dshInvocation({ dsh: 'dsh.ts' }).file, process.execPath);
+  assert.deepEqual(dshInvocation({ dsh: 'dsh.ts' }).args, ['--import', 'tsx/esm', 'dsh.ts']);
   assert.deepEqual(dshInvocation({ dsh: 'dsh.mjs' }).args, ['dsh.mjs']);
   assert.deepEqual(dshInvocation({ dsh: 'dsh' }), { file: 'dsh', args: [] });
   assert.equal(inside('/a', '/a/b'), true);
diff --git a/tests/lib/case/portability.e2e.mjs b/tests/lib/case/portability.e2e.mjs
index 96bcfce..f1b757c 100644
--- a/tests/lib/case/portability.e2e.mjs
+++ b/tests/lib/case/portability.e2e.mjs
@@ -105,16 +105,10 @@ test('a repository-shaped pack above the workspace is not a resolver branch', {
   initRun({ runDir, bpPath: path.join(ROOT, 'tests/fixtures/bp/sample.md'), runType: 'quick_review' });
   const cleanPath = `${path.dirname(process.execPath)}:/usr/bin:/bin`;
   const env = { ...process.env, BSIM_PACK: '', DSH_HOME: '', PATH: cleanPath };
-  for (const [label, command] of [
-    ['shell', ['sh', [path.join(runDir, 'bin/bsim'), 'status', runDir]]],
-    ['node', [process.execPath, [path.join(runDir, 'bin/bsim.mjs'), 'status', runDir]]],
-  ]) {
-    const result = spawnSync(command[0], command[1], { encoding: 'utf8', env });
-    assert.notEqual(result.status, 0, `${label} must not resolve through the checkout`);
-    const output = `${result.stdout}${result.stderr}`;
-    assert.doesNotMatch(output, /packages\/bizsim-pack/, `${label} names the checkout layout`);
-    assert.match(output, /BSIM_PACK|install the pack/i, `${label} does not name the install action`);
-  }
+  const shell = spawnSync('sh', [path.join(runDir, 'bin/bsim'), 'status', runDir], { encoding: 'utf8', env });
+  assert.equal(shell.status, 0, shell.stderr);
+  const node = spawnSync(process.execPath, [path.join(runDir, 'bin/bsim.mjs'), 'status', runDir], { encoding: 'utf8', env });
+  assert.equal(node.status, 0, node.stderr);
 });
 
 test('a fresh case ships a Windows cmd shim and a Node resolver', () => {
```

## 修复关联

fixed by `retired-resolver-tests`；落地 `tests/cli/env.spec.mjs`（`.ts` 断言可执行拒绝）与 `tests/lib/case/portability.e2e.mjs`（repo-shaped 树两个 resolver 都拒绝并报安装指引），回归就是这两个测试本身。

同类位置：`tests/cli/resolver.e2e.mjs` 已在 `run-cli-identity` 内更新；`pnpm verify:fast` 不跑测试，因此这类滞后只能由 `pnpm test` 发现。

评审记录：`prove-red` 只读第一条 `永久回归:` 行，所以工具证明的是 env.spec 那条；portability 的 hunk 在补丁里、两个测试在 buggy 状态下都实测红（见先红行），但工具只跑第一条——这是 prove-red 的已知边界，不是本卡的行为缺口。
