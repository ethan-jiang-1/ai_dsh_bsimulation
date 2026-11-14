---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-035: bsim adopt 复制失败后在空 workspace 留下 run set

## 症状

`bsim adopt` 在复制失败时已经在空 workspace 创建了 run set：

```text
adopt status 2
stderr: bsim: copy verification failed (47/53909 -> 46/53907); nothing adopted
dst entries [ 'runs' ]
dst runs [ '.gitignore' ]
```

命令注释自己写着“a refused adopt must not add `.gitignore` (or anything else) to the
workspace”，但失败路径留下了 `runs/.gitignore`。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs` 在 `copyCaseInto` 之前调用
`ensureRunsDir(workspace)`；`copyCaseInto` 失败时 `staging` 被删除，但
`ensureRunsDir` 创建的 `runs/` 与 `.gitignore` 没有回滚。触发条件可以是源 case 里
有 `.bsim.lock`/`manifest.json` 等 `EXCLUDED` 文件：`countTree(source)` 计入它们，
复制时被过滤，verification 失败。

## 复现

```sh
# 建一个源 case，并塞入 .bsim.lock
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace <tmp>/src --slug src --bp tests/fixtures/bp/sample.md --type quick_review --question 'Q?'
touch <tmp>/src/runs/case-src/.bsim.lock
node packages/bizsim-pack/scripts/bsim/cli.mjs adopt <tmp>/src/runs/case-src --workspace <tmp>/dst
# status 2; <tmp>/dst/runs/.gitignore exists
```

## 本该红的检查

`tests/cli/adopt.e2e.mjs` 只覆盖 occupied target、非 run source、home；没有“copy 在
`ensureRunsDir` 之后失败”的用例。

## 修好判据

- 永久回归: `tests/cli/adopt.e2e.mjs` :: `a failed adopt leaves a fresh workspace without runs`；
  用 `.bsim.lock` 或注入 `copyCaseInto` 失败，断言 `dst/runs` 不存在。
- 要么先 copy 到 workspace 外的 staging，成功后再创建 `runs/` 并 rename；
  要么记录 `ensureRunsDir` 是否新建了 `runs/`，失败时只在它仍为空时删掉。
- `--move` 失败时同样不删源、不留目标。

## 修复关联

- 期望 `fix: direct`（adopt 的 staging/rollback）。
- oracle：命令自身的注释 + `openspec/specs/deployment/spec.md` 的
  `A rejected init leaves the workspace unchanged` 的同一边界原则。
- 证据（2026-11-14，direct）: `tests/cli/adopt.e2e.mjs` :: a failed adopt leaves a fresh workspace without runs 先红后绿；`pnpm test` 全lane通过。
