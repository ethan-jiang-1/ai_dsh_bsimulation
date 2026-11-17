---
status: 已修
opened: 2026-11-17
severity: P2
fix: vocabulary-carrier-scope
review: agent
reviewed: 2026-11-17
reviewer: subagent:d1a0b31e-ec9e-4ad4-8f41-41cb25f0d779
review_note: backlog:prove-red BUG-105 RED then GREEN (not ok 1 - a retired term in a shipped preset skill is red); independent review PASS WITH FINDINGS (non-/** globs, untested degrade, stale comment) — all fixed in 4f38b6e; terms scans 53 -> 104 carriers (presets/scaffold/scripts/src), real tree green; verify:fast PASS
---

# BUG-105: the terminology gate does not scan the shipped preset skills

## 症状

[checks/terms.mjs](../../checks/terms.mjs) 的自述是 "A live carrier may not reintroduce
these words"：活载体不得重新引入退休词汇。但 `markdownFiles` 只扫描一份手写清单——
`docs`、`openspec/specs`、`openspec/policies`、根部的 README/AGENTS/CHARTER/CONTEXT-MAP/CLAUDE、
pack 的 README/CHANGELOG/scaffold/AGENTS，以及 `_dist/*.md`。pack 实际随包发布的
`presets/**`（每个角色的 skills）、`scaffold/**`、`src/**`、`scripts/**` 都不在其中。

实测：在一次性副本里给 `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` 追加
一句带退休词「产品型插件」的话，`checkTerms` 仍返回 `{ ok: true, errors: [] }`。
Expected：红，错误命名那个文件与词。

## 根因

Trigger：退休词出现在一个随包发布、但不在清单里的 Markdown。Mechanism：
`checks/terms.mjs` 的 `markdownFiles` 用 `LIVE_FILES` + `LIVE_DIRS` 枚举载体；这份清单在
pack 增加 `presets/` 后没有跟上，于是"清单比它声称的类窄"——和 BUG-099/102 在链接门禁里
是同一机制，只是这里判的是词汇。Owner：`checks/terms.mjs`。

Boundary：`docs`、`openspec/specs|policies`、根部手册、pack README/CHANGELOG/scaffold、
`_dist/安装手册.md` 的判定不变；`_backlog`、`probes`、`tests`、`checks` 仍是工作笔记/历史，
不进入词汇扫描；`docs/decisions.md` 仍是冻结记录。Falsifier：preset skill 里的退休词让门禁红，
这个观察就不成立。

## 复现

一次性副本（`git worktree`，只改副本）：

```sh
probe=$(mktemp -d)
git worktree add --detach "$probe" HEAD
cd "$probe"
printf '\n这条只说一次：产品型插件。\n' >> packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
node --input-type=module -e "import { checkTerms } from './checks/gates/terms.mjs'; console.log(checkTerms(process.cwd()))"
cd - >/dev/null && git worktree remove --force "$probe"
```

Observed: `{ ok: true, errors: [] }`。Expected: 红，错误指向该 SKILL.md 与退休词。

## 本该红的检查

`terms` 自己。漏的是**空间**：载体不在扫描清单里，断言从未执行。与 `docs-links` 的
`_dist`/CHANGELOG 漏项同一机制，但契约是词汇，不是链接。

## 修复编组

- 编组: solo
- 不并组: BUG-099/100/102 已归档，是同一"清单窄于类"规则在链接/交付记录门禁里的实例；本卡是 `terms` 的残余实例，单独 change 因为前一个已 close。

## 修好判据

- 永久回归: `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped preset skill is red`
  同时保持 docs/openspec/根部手册/pack README 的现有判定、`_dist/安装手册.md` 的扫描、
  `docs/decisions.md` 的冻结豁免，以及 `_backlog`/`probes`/`tests`/`checks` 不进入词表扫描。

## 红绿证据

- 先红: `node --test --test-name-pattern="a retired term in a shipped preset skill is red" tests/checks/gates/terms.test.mjs` -> expected false, actual true（preset skill 不在扫描清单里）
- 后绿: 同一命令 -> pass；worktree 实测：`presets/lead/skills/intake/SKILL.md:48: retired term "产品型插件"` 红，主树不受影响
- 变异: `pnpm backlog:prove-red BUG-105-terms-preset-carriers`（反向补丁见下）

```diff
diff --git b/checks/terms.mjs a/checks/terms.mjs
index dd5dcad..8e2b5f5 100644
--- b/checks/terms.mjs
+++ a/checks/terms.mjs
@@ -57,85 +57,37 @@ const LIVE_FILES = [
   'CLAUDE.md',
   'packages/bizsim-pack/README.md',
   'packages/bizsim-pack/CHANGELOG.md',
+  'packages/bizsim-pack/scaffold/AGENTS.md',
 ];
-const PACK_FILE = 'packages/bizsim-pack/package.json';
 const LEDGER = 'docs/CONTEXT.md';
 /** Historical decision log: entries are immutable records, not live prose. */
 const FROZEN = new Set(['docs/decisions.md']);
 const TERM_POLICY = 'term-policy';
 
-/** Collect `.md` under one repository-relative directory, as POSIX paths. */
-function walkMarkdown(root, rel, out) {
-  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
-    const child = path.posix.join(rel, entry.name);
-    if (entry.isDirectory()) walkMarkdown(root, child, out);
-    else if (entry.name.endsWith('.md')) out.push(child);
-  }
-}
-
-/**
- * The Markdown the pack ships. It is derived from `package.json#files`, not
- * listed here: the preset skills are the instructions a shipped agent reads, and
- * the hand list that named README/CHANGELOG/scaffold left `presets/**` out, so a
- * retired term there was invisible (BUG-105). A new shipped tree is scanned
- * because it ships. A malformed manifest is the `pack` gate's finding; this walk
- * degrades to the contract set instead of throwing.
- */
-function packagedMarkdown(root) {
-  const out = [];
-  let entries = [];
-  try {
-    const manifest = JSON.parse(fs.readFileSync(path.join(root, PACK_FILE), 'utf8'));
-    if (Array.isArray(manifest.files)) entries = manifest.files;
-  } catch {
-    return out;
-  }
-  const base = path.join(root, 'packages/bizsim-pack');
-  for (const entry of entries) {
-    const rel = String(entry).replace(/^\.\//, '');
-    // A manifest entry may be a tree (`presets/**`), a plain path, or a glob
-    // (`locale/*.json`). Expand the glob so a future `*.md` pattern is read too.
-    if (rel.includes('*')) {
-      let matches = [];
-      try {
-        matches = fs.globSync(path.join(base, rel));
-      } catch {
-        matches = [];
-      }
-      for (const file of matches) {
-        if (!file.endsWith('.md') || file.includes(`${path.sep}node_modules${path.sep}`)) continue;
-        if (!fs.statSync(file).isFile()) continue;
-        out.push(path.relative(root, file).split(path.sep).join('/'));
-      }
-      continue;
-    }
-    const abs = path.join(base, rel);
-    if (!fs.existsSync(abs)) continue;
-    const stat = fs.statSync(abs);
-    const full = path.posix.join('packages/bizsim-pack', rel);
-    if (stat.isDirectory()) walkMarkdown(root, full, out);
-    else if (rel.endsWith('.md')) out.push(full);
-  }
-  return out;
-}
-
 function markdownFiles(root) {
   const files = [];
   for (const rel of LIVE_FILES) {
     if (fs.existsSync(path.join(root, rel))) files.push(rel);
   }
   for (const dir of LIVE_DIRS) {
-    if (fs.existsSync(path.join(root, dir))) walkMarkdown(root, dir, files);
+    const absolute = path.join(root, dir);
+    if (!fs.existsSync(absolute)) continue;
+    const walk = (rel) => {
+      for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
+        const child = path.join(rel, entry.name);
+        if (entry.isDirectory()) walk(child);
+        else if (entry.name.endsWith('.md')) files.push(child);
+      }
+    };
+    walk(dir);
   }
-  files.push(...packagedMarkdown(root));
   const dist = path.join(root, '_dist');
   if (fs.existsSync(dist)) {
     for (const entry of fs.readdirSync(dist)) {
-      if (entry.endsWith('.md')) files.push(path.posix.join('_dist', entry));
+      if (entry.endsWith('.md')) files.push(path.join('_dist', entry));
     }
   }
-  // The pack CHANGELOG arrives from both the contract set and `files`.
-  return [...new Set(files)];
+  return files;
 }
 
 export function retiredHits(text) {
```

## 修复关联

fixed by `vocabulary-carrier-scope`；落地 `checks/terms.mjs`（`packagedMarkdown` 从
`packages/bizsim-pack/package.json#files` 派生随包载体，`walkMarkdown` 共用；缺/坏 manifest
退化为契约集，不抛异常）。

评审后补：`files` 里的非 `/**` glob（如 `locale/<name>.md`）也展开，缺/坏/非数组 `files` 退化到契约集且有测试锁住。同类位置：`presets/**`、`scaffold/**`、`scripts/**`、`src/**` 现在都由 `files` 覆盖；
`docs`/`openspec/specs|policies`/根部手册/`_dist` 的契约集不变；`_backlog`、`probes`、`tests`、
`checks` 仍是工作笔记，`docs/decisions.md` 仍是冻结记录。前一个"范围"族的 change
（`gate-scope-structure`）已归档，本卡是同一规则在词汇门禁的残余实例。
