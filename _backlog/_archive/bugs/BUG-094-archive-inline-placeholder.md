---
status: 已修
opened: 2026-11-16
severity: P2
fix: archive-inline-placeholder
review: agent
reviewed: 2026-11-16
reviewer: subagent:7df8d384-bed6-4e67-8762-40615de74bbd
review_note: backlog:prove-red BUG-094-archive-inline-placeholder RED then GREEN; independent review PASS
---

# BUG-094: The archive inline check treats a placeholder as a card pointer

## 症状

`checkDocsLinks` reports a placeholder as a missing card pointer. An archived
bug card containing `` `_backlog/issues/...` `` yields:

```text
_backlog/_archive/bugs/BUG-001-x.md -> archive inline card pointer _backlog/issues/... does not resolve (live or archive)
```

The token is a placeholder, not a card reference. The two current instances were
removed from the just-archived BUG-089/091 cards as a landing cleanup, but the
predicate still false-positives on a placeholder in any future archived card.

Contract: `_backlog/AGENTS.md` says archived cards keep their card pointers
resolving; a placeholder is not a pointer.

## 根因

The inline pass in `checks/gates/docs-links.mjs` (`archivePointerErrors`) matches
`_backlog/...` with `[A-Za-z0-9_./-]+`, which includes `...`; it skips `<`, `*`,
and `{{` but not an ellipsis. The literal and archive counterparts do not exist,
so the pass reports a missing card pointer.

Boundary to keep green: a real missing inline card pointer
(_backlog/issues/gone.md) still reports; a followed archived target still
passes; historical `tests/...` paths stay exempt; `<...>`, `*`, and `{{`
placeholders stay skipped.

## 复现

```sh
node --input-type=module - <<'JS'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkDocsLinks } from './checks/gates/docs-links.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'placeholder-'));
fs.mkdirSync(path.join(root, '_backlog/_archive/bugs'), { recursive: true });
fs.writeFileSync(path.join(root, '_backlog/_archive/bugs/BUG-001-x.md'), 'See `_backlog/issues/...`.\n');
console.log(checkDocsLinks(root).errors);
JS
# -> ['_backlog/_archive/bugs/BUG-001-x.md -> archive inline card pointer _backlog/issues/... does not resolve (live or archive)']
```

## 本该红的检查

`none: P2.` The BUG-091 test covers a followed target and a real missing pointer;
it has no placeholder case.

## 修复编组

- 编组: solo
- 不并组: BUG-089/091 are the archive pointer shapes; this is placeholder classification.

## 修好判据

- 永久回归: `tests/checks/repo-gates.test.mjs` :: `an archive inline placeholder is not a card pointer`
- A token containing `...` is skipped by the archive inline pass; a real missing
  inline card pointer still reports; historical `tests/...` paths stay exempt.
- Boundary: followed archived targets; `<...>`, `*`, `{{` placeholders.

## 红绿证据

- 先红: the reproduction's `checkDocsLinks` returned two errors for the ellipsis tokens; `node --test --test-name-pattern "an archive inline placeholder is not a card pointer" tests/checks/repo-gates.test.mjs` → `not ok 1` with `_backlog/_archive/bugs/BUG-001-x.md -> archive inline card pointer _backlog/issues/... does not resolve (live or archive)` (and the `_archive/issues/...` twin). With the reverse patch (the `...` skip removed) the same test fails.
- 后绿: the same test → `ok 1`; the reproduction reports 0 errors; a real missing _backlog/issues/gone.md still reports through the existing BUG-091 test; the followed archive target and historical `tests/...` paths stay green; the census was updated for the new repo-gates case; `pnpm test:checks` (54 files) and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-094-archive-inline-placeholder` → RED, then GREEN.
- diff (the `...` skip is the reverse mutation; the named test fails on the placeholder errors):

```diff
diff --git a/checks/gates/docs-links.mjs b/checks/gates/docs-links.mjs
index 54338a9..43842ce 100644
--- a/checks/gates/docs-links.mjs
+++ b/checks/gates/docs-links.mjs
@@ -75,7 +75,7 @@ function archivePointerErrors(root, errors) {
     let token;
     while ((token = inline.exec(text))) {
       const raw = token[1].split('#')[0];
-      if (raw.includes('<') || raw.includes('*') || raw.includes('{{') || raw.includes('...')) continue;
+      if (raw.includes('<') || raw.includes('*') || raw.includes('{{')) continue;
       if (exists(path.resolve(root, raw))) continue;
       if (!raw.startsWith('_backlog/_archive/')
         && exists(path.resolve(root, raw.replace(/^_backlog\//, '_backlog/_archive/')))) continue;
```

## 修复关联

- `checks/gates/docs-links.mjs` (archive inline pass)
- `tests/checks/repo-gates.test.mjs` (new placeholder case)
- `_backlog/AGENTS.md` (placeholder rule)
- `checks/test/suite-census.json` (new repo-gates case)
