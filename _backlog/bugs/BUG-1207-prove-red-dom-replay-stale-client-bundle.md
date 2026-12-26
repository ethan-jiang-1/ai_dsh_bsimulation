---
status: 修就绪
opened: 2026-12-26
severity: P1
source: toolchain
fix: prove-red-dom-replay-client-rebuild
family: runner-gate-selection-gap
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
- 变异: pnpm backlog:prove-red BUG-1207-prove-red-dom-replay-stale-client-bundle (待实跑覆盖)

```diff
pending
```

## 修复关联

`tools/backlog/prove-red.ts`, `tests/checks/backlog/prove-red.test.ts`, `openspec/changes/prove-red-dom-replay-client-rebuild/`
