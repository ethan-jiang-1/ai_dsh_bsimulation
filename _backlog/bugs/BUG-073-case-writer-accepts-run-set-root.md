---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-case-identity-containment
---

# BUG-073: import/migrate/restore 接受 runs 根目录作为 case target

## 症状

`bsim import <tar> <workspace>/runs` 在 `<workspace>/runs` 为空时成功，把 case
bundle 直接放到 run-set 根：

```text
import runs-root: exit 0
<ws>/runs/state.json exists
<ws>/runs/case-* absent
bsim list --workspace <ws> -> 2
  bsim: workspace <ws> is a run set, not a project directory
```

`migrate-case` 和 `restore --to` 使用同一 `assertCaseRoot` 语义；静态同样接受
空 `<ws>/runs` 作为 target。

## 根因

`packages/bizsim-pack/src/lib/case-export.mjs` 的 `importCase`、
`scripts/bsim/commands/migrate.mjs`、`lib/case-archive.mjs` 的 `restoreCase` 都调用
`assertCaseRoot(target)`；该函数只拒绝 pack/home/DSH-owned roots，不要求 target
是 `<workspace>/runs` 下的 case leaf，也不拒绝 basename 为 `runs` 的 run-set 根。

## 复现

```sh
bsim init --workspace <src> --slug x ...; bsim export <src>/runs/case-x --out x.tar
mkdir -p <dst>/runs
bsim import x.tar <dst>/runs
# exit 0; <dst>/runs/state.json exists; bsim list --workspace <dst> fails
```


## 本该红的检查

import/migrate/restore 只测 target 在 pack/home 内被拒，没有“target 是 run-set
根/空 runs 目录”的用例；`assertCaseRoot` 的边界只覆盖保护根，不覆盖 case 位置。

## 修好判据

- 永久回归: `tests/cli/export.e2e.mjs`（或 export spec）::
  `import refuses the run-set root as a case target`；migrate/restore 同。
- `assertCaseRoot` 或调用方要求 target 的 basename 不是 `runs`，且/或 target 不在
  run-set 根本身；run bundle 必须位于 `<workspace>/runs/<case>`。
- 正常的 `<ws>/runs/case-new` target 不受影响。

## 修复关联

- 期望 `fix: direct`（case target 位置 guard）。
- oracle：`openspec/specs/deployment/spec.md:158-162`（case data 位于 user
  workspace）与 `run-protocol` 的 `<workspace>/runs` 布局。
