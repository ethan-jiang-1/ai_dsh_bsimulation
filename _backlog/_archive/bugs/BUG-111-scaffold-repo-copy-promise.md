---
status: 已修
opened: 2026-11-17
severity: P2
fix: run-manual-self-containment
review: agent
reviewed: 2026-11-18
reviewer: subagent:af0a1b9a-aaa5-4086-bec9-45c9f9ee5004
review_note: backlog:prove-red BUG-111 RED then GREEN (not ok 1 - the run manual names only installed or run-local bsim branches); review findings addressed in 08a3be3
---

# BUG-111: the run manual advertises a repository-copy fallback for the run-local bsim

## 症状

三处模型可见的 runtime 手册把 `./bin/bsim` 的分支写成
`BSIM_PACK → PATH → repo copy`：
[AGENTS.md](../../packages/bizsim-pack/scaffold/AGENTS.md) 第 38 行、
[run README](../../packages/bizsim-pack/scaffold/templates/run/README.md) 第 36 行、
[OPERATIONS.md](../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md)
第 112 行（“`PATH`, then the repository copy”）。用户项目没有 repository copy；
模型可能把这个 dev-only 分支当成可用路径。

## 根因

手册记录了 resolver 的最后一个 fallback（仓库 checkout 的 `packages/bizsim-pack`），
但这是开发布局，不是安装用户的运行面。owner：scaffold 文档 / package README。
boundary：`BSIM_PACK` 和 `DSH_HOME` profile 分支保留；`PATH` 的 `bsim` 保留；
repo copy 只应在显式的开发说明里出现。证伪：用户项目里存在可用的 repo copy
（或手册明确标注 dev-only），这条就成立。

## 复现

```sh
grep -n 'repo copy\|repository copy' \
  packages/bizsim-pack/scaffold/AGENTS.md \
  packages/bizsim-pack/scaffold/templates/run/README.md \
  packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep 'packages/bizsim-pack'
```

Observed：三处手册都列 repo copy；tarball 没有 `packages/bizsim-pack`。
Expected：手册只列安装用户可用的分支（`BSIM_PACK` / profile / PATH），
repo copy 只出现在开发文档或显式 `--which` 说明里。

## 本该红的检查

`doc-contract` 只检查 case router 的关键标记；没有 gate 检查 run manual 的
`bsim` 分支顺序是否只含 runtime 可用的分支。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-109（a runtime manual names only installed or run-local bsim branches）
- 同组: BUG-109（primary）, BUG-110

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the run manual names only installed or run-local bsim branches`
  同时保持 `./bin/bsim --which` 的分支顺序（代码）不变，直到
  [BUG-112](BUG-112-runtime-resolver-repo-fallback.md) 决定是否删掉 code fallback。

## 红绿证据

- 先红: `node --test --test-name-pattern="the run manual names only installed or run-local bsim branches" tests/contracts/doc-contract.spec.mjs` -> the run manual must not advertise a repository-copy branch（AGENTS.md/README.md/OPERATIONS.md 命中）
- 后绿: 同一命令 -> pass（修复后）；`node --test tests/contracts/doc-contract.spec.mjs` 24 pass
- 变异: `pnpm backlog:prove-red BUG-111-scaffold-repo-copy-promise`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scaffold/AGENTS.md a/packages/bizsim-pack/scaffold/AGENTS.md
index 3947a27..492ab8b 100644
--- b/packages/bizsim-pack/scaffold/AGENTS.md
+++ a/packages/bizsim-pack/scaffold/AGENTS.md
@@ -36,5 +36,5 @@ procedure. Do not infer the phase from the directory listing.
 - A v7 run keeps its copied manual; drift is a warning, not a migration.
 ## Commands
-`./bin/bsim` is the run-local CLI (`BSIM_PACK` → installed profile → `PATH`); Windows:
+`./bin/bsim` is the run-local CLI (`BSIM_PACK` → `PATH` → repo copy); Windows:
 `bin\bsim.cmd`. `bsim list/index --workspace <project>` read `runs/`; legacy
 `BSIM_CASES`/`--data` were removed in 0.3.0.
diff --git b/packages/bizsim-pack/scaffold/templates/run/README.md a/packages/bizsim-pack/scaffold/templates/run/README.md
index ad5c0b1..ddc8d2e 100644
--- b/packages/bizsim-pack/scaffold/templates/run/README.md
+++ a/packages/bizsim-pack/scaffold/templates/run/README.md
@@ -34,5 +34,5 @@ only when lost. It is not a second state or a gate input.
 | `journal.md` | curated run diary | Ref | yes | init |
 | `TRACE.md` | derived execution projection | Ref | no | `bsim trace --write` |
-| `bin/` | run-local `bsim` resolver (`BSIM_PACK`/installed profile/`PATH`) | when running commands | no | init |
+| `bin/` | run-local `bsim` resolver (`BSIM_PACK`/`PATH`/repo) | when running commands | no | init |
 
 Templates are scaffolds (`*.template.md`, `*.template.json`, `.example.json`):
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
index a05c0a0..cc5c33e 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
@@ -109,6 +109,5 @@ carries the rationale.
 ## Commands
 
-`./bin/bsim` is the run-local CLI; it resolves `BSIM_PACK`, then the pack
-installed in a profile under `DSH_HOME`, then `bsim` on `PATH`. `bsim` in prose
-means it. `bsim list --workspace <project>`
+`./bin/bsim` is the run-local CLI; it resolves `BSIM_PACK`, then `bsim` on
+`PATH`, then the repository copy. `bsim` in prose means it. `bsim list --workspace <project>`
 reads the project's `runs/`; the legacy `BSIM_CASES` path was removed in 0.3.0.
```

## 修复关联

fixed by `run-manual-self-containment`；落地 `packages/bizsim-pack/scaffold/AGENTS.md`、`scaffold/templates/run/README.md`、`scaffold/templates/run/reference/OPERATIONS.md` 的分支清单（`BSIM_PACK` → 已安装 profile → `PATH`）。代码侧的 repo fallback 由 `run-cli-identity`（BUG-112）删除；本卡只改手册。
