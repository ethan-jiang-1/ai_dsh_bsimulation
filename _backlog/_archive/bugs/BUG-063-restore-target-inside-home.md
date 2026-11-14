---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-063: bsim restore --to 可以把 run 搬进 DSH home

## 症状

`bsim restore <archived> --to <DSH_HOME>/restored-case` 退出 0，并把 run bundle
（含 `state.json`）搬进 DSH home：

```text
restore 0
target exists true
```

这违反“case data 必须在用户 workspace、pack/home 之外”；`bsim import` 和
`migrate-case` 都会用 `assertCaseRoot` 拒绝，restore 不会。

## 根因

`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `restoreCase`：

```js
const target = to ? path.resolve(to) : path.join(..., original);
```

只检查 target 是空目录/不存在，没有 `assertCaseRoot(target)` 或 pack/home 包含检查；
`commands/archive.mjs` 把 `--to` 原样传入。

## 复现

```sh
bsim init --workspace <tmp>/project --slug x ...
bsim archive <tmp>/project/runs/case-x --yes
bsim restore <archive>/case-x__... --to <tmp>/home/restored-case
# exit 0; <home>/restored-case/state.json exists
```

## 本该红的检查

`tests/cli/archive.e2e.mjs` 只测默认 restore 到原 basename/空 target，没有
`--to` 受保护根的用例；`assertCaseRoot` 已存在于 import/migrate。

## 修好判据

- 永久回归: `tests/cli/archive.e2e.mjs` ::
  `restore --to refuses the pack, home, and DSH-owned roots`。
- `restoreCase` 在 rename 前对 target 调 `assertCaseRoot`（或等价 pack/home 检查）；
  拒绝时不移动、不改 sidecar。
- 默认 target 行为不变。

## 修复关联

- 期望 `fix: direct`（restore target guard）。
- oracle：`openspec/specs/deployment/spec.md:158-162`（Case data outside pack/home）；
  `assertCaseRoot` 的既有边界。
- 证据（2026-11-14，direct）: `tests/cli/archive.e2e.mjs` :: restore --to refuses the pack, home, and DSH-owned roots 先红后绿；`pnpm test` 全lane通过。
