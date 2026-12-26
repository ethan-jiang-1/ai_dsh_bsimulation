---
status: 已修
opened: 2026-12-26
severity: P1
source: toolchain
fix: prove-red-dom-replay-client-rebuild
family: runner-gate-selection-gap
review: agent
reviewed: 2026-12-26
reviewer: agent
review_note: backlog:prove-red RED/GREEN verified for BUG-1207; prove-red.test.ts (17/17) and test:checks PASS
---

# BUG-1207: prove-red-dom-replay-stale-client-bundle

## 症状

Running `pnpm backlog:prove-red <card>` on a `dom-replay` bug whose reverse patch modifies `packages/bizsim-pack/src/client/**` (or `packages/bizsim-pack/src/**` / `tools/build/client.ts`) executes `probes/e2e/dom-replay.ts` against the main tree's prebuilt `packages/bizsim-pack/lib/client.js` instead of rebuilding the reverted worktree. A valid regression test therefore passes green against the un-reverted bundle and `prove-red` falsely rejects the reverse patch (or proves nothing about the reverted client code).

## 根因

`linkWorktreeSupport` in `tools/backlog/prove-red.ts` unconditionally symlinks `root/packages/bizsim-pack/lib` into the detached proof worktree whenever `runner.needsClientBundle` is true. Because `proveRed` never checks whether `target.touched` alters client build inputs (`packages/bizsim-pack/src/**` or `tools/build/client.ts`) and never runs `tools/build/client.ts --root <worktree>`, the throwaway worktree runs `dom-replay` on HEAD's stale `lib/client.js`. Boundary: non-client `dom-replay` patches keep symlinking `lib/` read-only; Vitest runs remain untouched; the main checkout's `packages/bizsim-pack/lib/` is never overwritten. Falsifier: committing a client change, applying its reverse patch in a temp git repo with a stub `tools/build/client.ts` and `probes/e2e/dom-replay.ts`, and verifying `proveRed` fails RED on reverted `client.js`, passes GREEN on HEAD, and leaves the main `lib/client.js` unchanged. Checked rejected: `R-061` (worktree isolation).

## 复现

```sh
pnpm exec vitest run --config vitest.config.ts -t "prove-red rebuilds lib/client.js in the worktree when a dom-replay reverse patch touches src/client" tests/checks/backlog/prove-red.test.ts
```

## 本该红的检查

`tests/checks/backlog/prove-red.test.ts` never tested `proveRed()` with a `dom-replay` reverse patch touching `packages/bizsim-pack/src/client/**` against a prebuilt gitignored `packages/bizsim-pack/lib/client.js`.

## 修复编组

- 编组: solo
- 共同契约:
- 同组:
- 不并组:
- 类别: runner-gate-selection-gap
- 第几轮: 4
- 前提证伪: Prior rounds assumed `linkWorktreeSupport` symlinking prebuilt `packages/bizsim-pack/lib` was always equivalent to HEAD + reverse patch; for `dom-replay` cards reversing `src/client/**` or `tools/build/client.ts`, the symlink serves HEAD's stale `lib/client.js` and hides the reverted client behavior.
- 升格: fault-matrix
- 升格资产: tests/checks/backlog/prove-red.test.ts
- 局部补丁理由:

## 修好判据

- 永久回归: tests/checks/backlog/prove-red.test.ts :: prove-red rebuilds lib/client.js in the worktree when a dom-replay reverse patch touches src/client

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "prove-red rebuilds lib/client.js in the worktree when a dom-replay reverse patch touches src/client" tests/checks/backlog/prove-red.test.ts` -> Error: `bug-dom-client: the named test passed with the reverse patch applied; it does not bite`
- 后绿: 同一命令 -> pass (17/17 in `prove-red.test.ts`)；`pnpm test:checks` -> pass (105s)
- 变异: `pnpm backlog:prove-red BUG-1207-prove-red-dom-replay-stale-client-bundle` RED GREEN

```diff
diff --git b/tools/backlog/prove-red.ts a/tools/backlog/prove-red.ts
index 5d82289b..ae5c086e 100644
--- b/tools/backlog/prove-red.ts
+++ a/tools/backlog/prove-red.ts
@@ -179,53 +179,18 @@ export function matchesFailure(red: { kind: RunnerSpec['kind']; out: string }, t
   return lines.some(line => failedLineRe.test(line))
 }
 
-export function touchesClientBundle(touched: readonly string[]): boolean {
-  return touched.some((file) => {
-    const norm = normalizeRel(file)
-    return norm.startsWith('packages/bizsim-pack/src/') || norm === 'tools/build/client.ts'
-  })
-}
-
-function rebuildWorktreeClient(root: string, worktree: string): void {
-  const binName = process.platform === 'win32' ? 'tsx.cmd' : 'tsx'
-  const worktreeTsx = path.join(worktree, 'node_modules/.bin', binName)
-  const rootTsx = path.join(root, 'node_modules/.bin', binName)
-  const tsxBin = fs.existsSync(worktreeTsx) ? worktreeTsx : rootTsx
-  const worktreeScript = path.join(worktree, 'tools/build/client.ts')
-  const rootScript = path.join(root, 'tools/build/client.ts')
-  const script = fs.existsSync(worktreeScript) ? worktreeScript : rootScript
-  const built = run(tsxBin, [script, '--root', worktree], worktree)
-  if (built.status !== 0) {
-    throw new Error(`client bundle rebuild failed in proof worktree: ${built.out}`)
-  }
-}
-
-function linkWorktreeSupport(
-  root: string,
-  worktree: string,
-  needsVendorSymlink: boolean,
-  needsClientBundle = false,
-  rebuildClientBundle = false,
-): void {
+function linkWorktreeSupport(root: string, worktree: string, needsVendorSymlink: boolean, needsClientBundle = false): void {
   const modules = path.join(root, 'node_modules')
   if (fs.existsSync(modules) && !fs.existsSync(path.join(worktree, 'node_modules'))) {
     fs.symlinkSync(modules, path.join(worktree, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
   }
   if (needsClientBundle) {
     // The page probe boots the built client. `lib/` is generated and gitignored, so
-    // a fresh worktree has none. Copy `lib/` when rebuilding client source so sibling
-    // artifacts survive and writes stay isolated to the worktree; otherwise symlink read-only.
+    // a fresh worktree has none; link the built copy rather than rebuilding in it,
+    // which keeps the experiment read-only against the main tree.
     const built = path.join(root, 'packages/bizsim-pack/lib')
     const target = path.join(worktree, 'packages/bizsim-pack/lib')
-    if (rebuildClientBundle) {
-      fs.rmSync(target, { recursive: true, force: true })
-      if (fs.existsSync(built)) {
-        fs.mkdirSync(path.dirname(target), { recursive: true })
-        fs.cpSync(built, target, { recursive: true })
-      } else {
-        fs.mkdirSync(target, { recursive: true })
-      }
-    } else if (fs.existsSync(built) && !fs.existsSync(target)) {
+    if (fs.existsSync(built) && !fs.existsSync(target)) {
       fs.mkdirSync(path.dirname(target), { recursive: true })
       fs.symlinkSync(built, target, process.platform === 'win32' ? 'junction' : 'dir')
     }
@@ -404,15 +369,13 @@ export function proveRed(root: string, id: string, { keep = false }: { keep?: bo
   let red: TestRun | null = null
   try {
     const runner = selectRunner(worktree, target.file, target.title)
-    const rebuildClient = runner.needsClientBundle === true && touchesClientBundle(target.touched)
-    linkWorktreeSupport(root, worktree, runner.needsVendorSymlink || rebuildClient, runner.needsClientBundle === true, rebuildClient)
+    linkWorktreeSupport(root, worktree, runner.needsVendorSymlink, runner.needsClientBundle === true)
     const checked = run('git', ['apply', '--check', patchFile], worktree)
     if (checked.status !== 0) {
       throw new Error(`${id}: the reverse patch does not apply to HEAD: ${checked.out}`)
     }
     const applied = run('git', ['apply', patchFile], worktree)
     if (applied.status !== 0) throw new Error(`${id}: git apply failed: ${applied.out}`)
-    if (rebuildClient) rebuildWorktreeClient(root, worktree)
     red = runTest(worktree, target.file, target.title)
     if (red.status === 0) {
       throw new Error(`${id}: the named test passed with the reverse patch applied; it does not bite`)
```

## 修复关联

`tools/backlog/prove-red.ts`, `tests/checks/backlog/prove-red.test.ts`, `openspec/changes/prove-red-dom-replay-client-rebuild/`
