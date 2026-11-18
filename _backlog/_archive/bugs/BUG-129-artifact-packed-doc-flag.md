---
status: 已修
opened: 2026-11-18
severity: P2
fix: packed-doc-flag-paths
review: agent
reviewed: 2026-11-18
reviewer: subagent:5e157088-e45a-4dc9-aec3-6f3338cb26c2
review_note: backlog:prove-red BUG-129 RED then GREEN (not ok 1 - a repo path in a command flag is red in a packed document); review PASS WITH FINDINGS (the colon case was vacuous) — tightened to --out:docs/x.md; checkPackArtifact green on the real pack; verify:fast PASS
---

# BUG-129: artifact doc scan misses repo paths in command flags

## 症状

`artifactViolations({docs:[{rel:'README.md', text:'Run \`bsim pack --out=docs/x.md\`.'}]})`
返回 `[]`。`--out=docs/x.md` 里的 `docs/` 是仓库路径，但 `REPO_ONLY_ANY` 只认
空白/括号/引号/backtick 后的 `docs/`，不认 `=`（也不认 `--out:` 等 flag 形状）。
一个 shipped README 可以把仓库路径写进命令参数而不红。

## 根因

[artifact.mjs](../../checks/release/artifact.mjs) 的 `REPO_ONLY_ANY` 边界类是
`(^|[\s(（"'\`])`；`--out=docs/x.md` 的前缀是 `=`，所以既不命中
`REPO_ONLY`（token 不以 `docs/` 开头）也不命中 `REPO_ONLY_ANY`。owner：
`checks/release/artifact.mjs`。boundary：URL、pack-relative token、diff fence
仍跳过；真正的 repo path 在 prose/link/flag 里都必须红。证伪：`--out=docs/x.md`
让 gate 红，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs
# artifact-doc-flag-repo-path -> CONFIRMED (flag-shaped repo path missed)
```

或直接调用 `artifactViolations`（valid files + docs 一段 `--out=docs/x.md`），
Observed：`[]`；Expected：一条 `repository-only path` 错误。

## 本该红的检查

`artifact` 的 packed-document rule。BUG-106/107 的修复覆盖了 `docs/...`、
`../docs/...`、Markdown link 和 diff fence，但漏了 flag 形状。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/release/artifact-clean.test.mjs` :: `a repo path in a command flag is red in a packed document`
  同时保持 URL、`scaffold/AGENTS.md`、diff block 的现有 clean case。

## 红绿证据

- 先红: `node --test --test-name-pattern="a repo path in a command flag is red in a packed document" tests/checks/release/artifact-clean.test.mjs` -> `--out=docs/x.md` 返回 `[]`（边界类只有空白/括号/引号）
- 后绿: 同一命令 -> pass；`node --test tests/checks/release/artifact-clean.test.mjs` 7 pass；真树 `checkPackArtifact` 0 错误
- 变异: `pnpm backlog:prove-red BUG-129-artifact-packed-doc-flag`（反向补丁见下）

```diff
diff --git b/checks/release/artifact.mjs a/checks/release/artifact.mjs
index ea6fa1a..e3d9f80 100644
--- b/checks/release/artifact.mjs
+++ a/checks/release/artifact.mjs
@@ -47,8 +47,8 @@ const CLIENT_BUNDLE = 'src/client/client.js';
 // so a future asset there would be a build input, not a runtime file.
 /** A shipped document addresses an installed reader: a repository path is a URL, not a checkout path. */
 const REPO_ONLY = /(^|\/)(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//;
-/** A command or sentence can carry the path mid-token: `node --test tests/x.spec.mjs`, `--out=docs/x.md`. */
-const REPO_ONLY_ANY = /(^|[\s(（"'`=:])(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//;
+/** A command or sentence can carry the path mid-token: `node --test tests/x.spec.mjs`. */
+const REPO_ONLY_ANY = /(^|[\s(（"'`])(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//;
 
 /** Drop ```diff/~~~diff blocks: a reverse patch is data, not a document claim. */
 function withoutDiffFences(text) {
```

## 修复关联

fixed by `packed-doc-flag-paths`；落地 `checks/release/artifact.mjs` 的 `REPO_ONLY_ANY`（边界类加 `=`/`:`），回归在 `tests/checks/release/artifact-clean.test.mjs`。同类位置：URL 豁免、pack-relative token、diff 围栏不变。
