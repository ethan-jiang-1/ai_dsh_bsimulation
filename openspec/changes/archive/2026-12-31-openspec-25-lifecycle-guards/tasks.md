# Tasks

## 1. Guard implementation (red-first)

- [x] 1.1 Create `tests/checks/openspec/lifecycle-guards.test.ts` per design Decision 5 (temporary-root pattern after `openspec-config.test.ts`: copy repo `config.yaml`, assert version pin === CLI version === 2.5.0, `lifecycle actions --json` lists both hooks with `mode: auto` + wrapper-routing instructions, `instructions create/archive --json` deliver `route-create-via-wrapper` / `route-archive-via-wrapper` with no `lifecycleError`) — single-file vitest run RED 3/3 on the 2.1.1 CLI/no-lifecycle state, GREEN 3/3 after the bump.
- [x] 1.2 Bump `package.json` devDep `@fission-ai/openspec` to `2.5.0` and run `pnpm install` (lockfile + node_modules) — `node_modules/.bin/openspec --version` prints `2.5.0`; `pnpm openspec:check` reports no version warning.
- [x] 1.3 Add the `lifecycle:` block to `openspec/config.yaml` (`route-create-via-wrapper` on `change.create.before`; `route-archive-via-wrapper` on `change.archive.before`; both `mode: auto`; instructions per design Decision 2) — suite GREEN; `openspec validate --all --strict` shows a passing `config/lifecycle` item.
- [x] 1.4 Add the lifecycle + `openspec update --force` trap note to `openspec/AGENTS.md` (skills row area, per design Decision 4) — `pnpm openspec:check` passes after the temporary cross-change bridge below.

## 2. Sighting

- [x] 2.1 Real entry: at repo root run `openspec lifecycle actions --json` and `openspec instructions create --json`; both list the matching auto guard; archive instructions list `route-archive-via-wrapper`.
- [x] 2.2 Falsifier: the guard suite was RED 3/3 before the CLI bump/lifecycle block and GREEN after; removing either assertion input fails the suite.

## Delivery Record

- 外部行为: none — repo tooling/configuration only (`skip_specs`); no externally observable product behavior changes
- 影响面: `package.json`, `pnpm-lock.yaml`, `openspec/config.yaml`, `openspec/AGENTS.md`, `tests/checks/openspec/lifecycle-guards.test.ts` (planned set at proposed state; `pnpm closeout -- --sync-record` reconciles against the real diff at apply)
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (lifecycle 块被删/hook 名漂移/守卫文案失焦) + version drift (devDep 或 node_modules CLI 回退)
- 选层理由: policy test 直接打在 config/CLI JSON 边界上，是能同时看到两类漂移的最低 seam；产品 vitest lane 对仓库工具链失明；更便宜的 prose 检查按 R-062 纪律不设
- 台阶: 1
- 实际跑了什么: `pnpm vitest run tests/checks/openspec/lifecycle-guards.test.ts` RED 3/3 before the bump, GREEN 3/3 after; `pnpm install` updated lockfile/node_modules to 2.5.0; `node_modules/.bin/openspec --version` = 2.5.0; `openspec validate --all --strict` = 23 passed / 0 failed; `pnpm openspec:check`, `pnpm verify:fast --strict-warnings` (30 gates) and `pnpm verify --strict-warnings` (32 gates incl. pack-install) PASS with the cross-change bridge; lifecycle/instructions commands listed the two auto guards.
- 证据坐标: `tests/checks/openspec/lifecycle-guards.test.ts`; `openspec/config.yaml` `lifecycle:` block; `package.json`/`pnpm-lock.yaml` 2.5.0; `openspec/AGENTS.md` lifecycle note.
- 先红检查: 3/3 RED on the 2.1.1 tree (version mismatch; `lifecycle` unknown command; `instructions create` unsupported) recorded before the install.
- 未执行的检查: full `pnpm test:checks` lane (the new suite ran GREEN 3/3) and `pnpm test:mutants` for this tooling-only change; `pnpm test:spec`/`e2e` not rerun for this change.
- 删除项: retired the stale 2.1.1 CLI pin; no product behavior or spec delta was added.
- 归属文件: `package.json`, `pnpm-lock.yaml`, `openspec/config.yaml`, `openspec/AGENTS.md`, `tests/checks/openspec/lifecycle-guards.test.ts`

## Deviation Register

- Temporary cross-change bridge: added `x-conforms-to` for the active `platform/host-runtime` requirement because the shared worktree contains `repo-harness-audit-closeout`'s shipped-pack edits; remove it only after that change is committed/archived. This is not product behavior in this change.
