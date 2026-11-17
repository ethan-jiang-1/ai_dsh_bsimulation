---
status: 已修
opened: 2026-11-17
severity: P2
fix: run-manual-self-containment
review: agent
reviewed: 2026-11-18
reviewer: subagent:af0a1b9a-aaa5-4086-bec9-45c9f9ee5004
review_note: backlog:prove-red BUG-110 RED then GREEN (not ok 1 - the run manual cites only case-local or pack-local references); review findings addressed in 08a3be3
---

# BUG-110: the run manual points at docs/design/50-run-state.md, which a user case does not have

## 症状

[PHASES.md](../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md)
第 70 行把 `docs/design/50-run-state.md` 当作 phase/gate 的权威：
“The gate column above is a summary; when they differ … `docs/design/50-run-state.md`.”
这份 reference 会被 `initRun` 复制进每个用户 case；用户 case 没有 `docs/`，
模型可能去读一个不存在的仓库设计文档。

## 根因

模型可见的 runtime 手册引用了仓库的 design doc，而不是 case-local 的
`reference/PHASES.md` / `state.json` / gate 输出。owner：
`packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`。
boundary：phase/gate 的运行时权威仍是 `state.json` + `bsim check`；case 内应
自包含或引用 pack 内文件。证伪：用户 case 里有 `docs/design/50-run-state.md`
可读，这条引用就有落点；没有则不该出现。

## 复现

```sh
sed -n '66,73p' packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep 'docs/design/50-run-state.md'
```

Observed：手册引用 `docs/design/50-run-state.md`；tarball 不含 `docs/`。
Expected：手册引用 case-local 的 contract，或把必要段落复制进 `reference/`。

## 本该红的检查

`doc-contract` 检查 `--gate` 列表和 advance matrix，不检查 run manual 的引用是否
能在 case 内解析；`docs-links` 检查仓库，`docs/design/50-run-state.md` 存在，所以绿。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-109（a runtime manual may cite only case-local or pack-local references）
- 同组: BUG-109（primary）, BUG-111

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the run manual cites only case-local or pack-local references`
  同时保持 `reference/PHASES.md` 的 phase/gate 表与 `phaseGates()` 一致。

## 红绿证据

- 先红: `node --test --test-name-pattern="the run manual cites only case-local or pack-local references" tests/contracts/doc-contract.spec.mjs` -> the run manual must not cite a repository-only path（PHASES.md 的 `docs/design/50-run-state.md` 命中）
- 后绿: 同一命令 -> pass（修复后）；`node --test tests/contracts/doc-contract.spec.mjs` 24 pass
- 变异: `pnpm backlog:prove-red BUG-110-scaffold-docs-design-path`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md a/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
index 0b3486b..7796dc9 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
@@ -67,7 +67,7 @@ The candidate lane is `candidates/C*/pev/c/iter-<n>`; PEV-C names
 ## Gate set
 
-The advance gate table is owned by the installed pack's `check.mjs` (what
-`bsim check <runDir> --gate ...` runs against `state.json`). The gate column
-above is a summary; when they disagree, the code wins.
+The advance gate table is owned by `check.mjs` and documented in
+`docs/design/50-run-state.md`. The gate column above is a summary; when they
+disagree, the code and the spec win.
 
 ## See also
```

## 修复关联

fixed by `run-manual-self-containment`；落地 `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`（gate 权威 = 已安装 pack 的 `check.mjs` + `state.json`）。同类位置：OPERATIONS/method-library 的 `_backlog`（BUG-109）、三处 repo copy（BUG-111）。
