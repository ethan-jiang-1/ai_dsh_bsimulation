---
status: 调查中
opened: 2026-12-25
severity: P2
source: toolchain
fix: none
family: none
---

# BUG-1195: After 7de32d2f, closeout's git-diff-unavailable fail-safe plan still runs test:coverage

## 症状

`inspectCloseout` 在 `changedFiles === null` 时构造 `['verify','--strict-warnings'] + ['test:coverage']`。
7de32d2f 把 sibling fallback（`runRoutedCli`）、`CLOSEOUT_FULL_COMMANDS`、CI 都换成 `test`，
commit 说明 `test:coverage` 在本地 pipeline 已禁用，docs（`dev-loop.md`、lane-router 注释）也写 full closeout
是 `verify --strict-warnings` + `test`。这个 fallback 还在跑 coverage + `posttest:coverage` gate
（`tools/dev/README.md` 也还记着旧 `--full` = test:coverage）。

```text
changedFiles: null
profile: full
commands: [ 'verify --strict-warnings', 'test:coverage' ]
uses test:coverage: true
lane-router full fallback is: [ 'verify --strict-warnings', 'test' ]
```

## 根因

7de32d2f 漏了 `inspectCloseout` 的 fail-safe plan。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-closeout-fallback.ts
```

## 本该红的检查

没有测试钉住 no-diff closeout fallback plan；只覆盖 `runRoutedCli` 的 fallback。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— no-diff fallback 必须与 lane-router full fallback 一致（test）。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/openspec/closeout.ts`
- 来源：Round 8 closeout-proof hunter。
