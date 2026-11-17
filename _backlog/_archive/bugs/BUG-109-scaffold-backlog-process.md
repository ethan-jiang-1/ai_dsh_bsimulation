---
status: 已修
opened: 2026-11-17
severity: P2
fix: run-manual-self-containment
review: agent
reviewed: 2026-11-18
reviewer: subagent:af0a1b9a-aaa5-4086-bec9-45c9f9ee5004
review_note: backlog:prove-red BUG-109 RED then GREEN (not ok 1 - the run manual does not instruct the model to use _backlog cards or red tests); independent review PASS WITH FINDINGS (shallow .md discovery, repo-root list, PHASES nit fixed in 08a3be3; the generated-wrapper comment is BUG-112's code) — verify:fast PASS, real init case clean
---

# BUG-109: the run manual tells the model to use _backlog cards and red tests

## 症状

`initRun` 把 `scaffold/templates/run` 复制进每个用户 case；其中
[OPERATIONS.md](../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md)
第 169 行说 “A feedback item that changes behavior gets a `_backlog` card and a red test”；
[method-library.md](../../packages/bizsim-pack/scaffold/templates/run/reference/method-library.md)
第 19 行说 “record it in `_backlog/methods/`”。用户 case 没有 `_backlog`，也没有
测试套件；这是把本仓库的开发流程写进 runtime 的模型可见手册。

## 根因

scaffold 的 reference 文档混入了 pack 自己的开发流程（卡片 + red test），而 runtime
的 feedback 落点是 case 内的 `human/FEEDBACK.md` + journal。owner：
`packages/bizsim-pack/scaffold/templates/run/reference/`。boundary：模型仍应记录
feedback、假设、gap；只是不创建 `_backlog`/测试。证伪：用户 case 里有 `_backlog`
或测试目录，这条指令就有落点；没有则不该出现。

## 复现

```sh
grep -n '_backlog' packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md \
  packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace /tmp/x --slug probe --bp ...
grep -R '_backlog' /tmp/x/runs/case-probe/reference
```

Observed：scaffold 含 `_backlog`，init 后 case 的 reference 也有；case 没有
`_backlog`/tests。Expected：run manual 只使用 case-local 的 feedback/journal 路径。

## 本该红的检查

`doc-contract` 检查 case router 的关键标记，不检查 reference 里是否出现
`_backlog`/tests；没有 gate 说 “runtime scaffold 不得引用仓库开发流程”。

## 修复编组

- 编组: cluster
- 共同契约: a model-visible runtime manual references only case-local or pack-local artifacts; it does not instruct the model to use the repository's development process or repo-only docs
- 同组: BUG-110-scaffold-docs-design-path, BUG-111-scaffold-repo-copy-promise
- 不并组: BUG-112/113/114 是 resolver 代码的 dev-only 分支/身份（代码，不是手册）；BUG-106/107 是发布物内容；BUG-108/115 是安装指引

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the run manual does not instruct the model to use _backlog cards or red tests`
  同时保持 feedback 的 case-local 落点（`human/FEEDBACK.md`/journal）和
  `scaffold/AGENTS.md` 的预算（≤60 行 / ≤500 词）。

## 红绿证据

- 先红: `node --test --test-name-pattern="the run manual does not instruct the model to use _backlog cards or red tests" tests/contracts/doc-contract.spec.mjs` -> the run manual must not name `_backlog` / red tests（OPERATIONS.md/method-library.md 命中）
- 后绿: 同一命令 -> pass（修复后）；`node --test tests/contracts/doc-contract.spec.mjs` 24 pass
- 变异: `pnpm backlog:prove-red BUG-109-scaffold-backlog-process`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
index a05c0a0..cc5c33e 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
@@ -168,7 +167,6 @@ reads the project's `runs/`; the legacy `BSIM_CASES` path was removed in 0.3.0.
 - `journal.md` is the human-readable diary; keep it short.
 - `TRACE.md` is derived: `./bin/bsim trace <this-dir> --write`.
-- A feedback item that changes behavior is recorded in `human/FEEDBACK.md` (and
-  the journal) so the next iteration or the operator can act on it; this run has
-  no repository card or test suite.
+- A feedback item that changes behavior gets a `_backlog` card and a red test
+  before the fix.
 
 ## Headless HITL
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md a/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
index 46f440a..ab7aa32 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
@@ -17,4 +17,4 @@ Methods are on-demand procedures. Read only the one the task or skill names.
 
 Each method lives as a skill in the relevant preset; this page is a pointer, not
-a second copy. If a method is missing, record the gap in `human/FEEDBACK.md` and
-the journal rather than inventing one silently.
+a second copy. If a method is missing, record it in `_backlog/methods/` rather
+than inventing one silently.
```

## 修复关联

fixed by `run-manual-self-containment`；落地 `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`（feedback → `human/FEEDBACK.md` + journal）与 `method-library.md`（缺方法记为 feedback/journal gap）。同类位置：PHASES 的 `docs/design` 引用（BUG-110）、三处 repo copy（BUG-111）已在同一 change 修掉。
