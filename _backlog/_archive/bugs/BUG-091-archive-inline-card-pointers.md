---
status: 已修
opened: 2026-11-16
severity: P2
fix: archive-pointer-completeness
review: agent
reviewed: 2026-11-16
reviewer: subagent:ce7882b4-4bf8-4c3c-ab8b-04285e653bef
review_note: backlog:prove-red BUG-091-archive-inline-card-pointers RED then GREEN; independent review PASS
---

# BUG-091: Archive inline card pointers are never checked

## 症状

The archive pointer fix covers Markdown links; inline code card pointers are
still unchecked. Two examples in the just-archived cards:

```text
_backlog/_archive/bugs/BUG-079-suite-discovery-no-census.md
  -> `_backlog/issues/<migration-card>` (target now archived; MISSING)

_backlog/_archive/bugs/BUG-051-utc-date-in-cards.md
  -> `_backlog/bugs/<owned-case-card>` (target now archived; MISSING)
```

`checkDocsLinks(process.cwd())` returns 0 errors: `docs-links` skips the
archive before its inline-code check, and `archivePointerErrors` only scans
Markdown links. The migration card was archived after BUG-079 was
archived, so the pointer rotted without a gate.

Contract: `_backlog/AGENTS.md` says archived cards keep their live-card
pointers resolving. The pointer is a live-card reference even when written in
inline code, which is how this repository usually names source cards.

## 根因

`checks/gates/docs-links.mjs` has two separate paths: live files get the inline
`...` path check; archive files are skipped wholesale, and the new
`archivePointerErrors` only parses Markdown links. Inline `_backlog/...`
pointers in archive cards are therefore never resolved. This is a different
mechanism from BUG-089's `../_archive` predicate.

Boundary to keep green: historical inline test paths under the archive stay
exempt; Markdown links and source-card pointers must resolve; a pointer to an
archived target must follow the target to `_backlog/_archive/...`.

## 复现

```sh
test -e _backlog/issues/<migration-card>.md; echo $?   # 1
test -e _backlog/bugs/<owned-case-card>.md; echo $?    # 1
node --input-type=module -e "import {checkDocsLinks} from './checks/gates/docs-links.mjs'; console.log(checkDocsLinks(process.cwd()).errors)"
# []
```

Evidence: `runtime/tmp/explore/hunt10/archive-pointer-gaps.log` and
`docs-links.log`.

## 本该红的检查

`none: P2.` The archive pointer test only writes Markdown links; the
inline-code archive exemption is tested for historical test paths, but no test
covers an inline card pointer.

## 修复编组

- 编组: cluster
- 共同契约: see BUG-089-archive-pointer-double-archive
- 同组: BUG-089-archive-pointer-double-archive
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/checks/repo-gates.test.mjs` :: `an archive inline card pointer follows its archived target`
- Inline `_backlog/(issues|bugs|_archive/(issues|bugs))/...` card pointers in
  archived issue/bug cards resolve; research materials and historical inline
  `tests/...` paths stay exempt.
- Boundary: live inline checks; Markdown archive pointers; archived research
  materials that are not cards.

## 红绿证据

- 先红: `node --test --test-name-pattern "an archive inline card pointer follows its archived target" tests/checks/repo-gates.test.mjs` → `not ok 1` with `expected: false, actual: true` because a missing inline _backlog/issues/... pointer produced no error. With the reverse patch (inline pass removed) the same test fails.
- 后绿: the same test → `ok 1`; the inline pointer to _backlog/issues/2026-01-01-x.md follows _backlog/_archive/issues/2026-01-01-x.md, a missing inline card pointer is reported, and the historical tests/lib/gone.spec.mjs inline path stays green; `pnpm test:checks` and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-091-archive-inline-card-pointers` → RED, then GREEN.
- diff:

```diff
diff --git a/checks/gates/docs-links.mjs b/checks/gates/docs-links.mjs
index 43842ce..1e19404 100644
--- a/checks/gates/docs-links.mjs
+++ b/checks/gates/docs-links.mjs
@@ -69,8 +69,7 @@ function archivePointerErrors(root, errors) {
     // Only archived issue/bug **cards** are in scope: a research shelf file is
     // material, not a card. A live-card path follows its `_backlog/_archive/...`
     // counterpart; a historical `tests/...` path is not a card pointer.
-    if (!rel.startsWith(`_backlog${path.sep}_archive${path.sep}issues${path.sep}`)
-      && !rel.startsWith(`_backlog${path.sep}_archive${path.sep}bugs${path.sep}`)) continue;
+    if (true) continue;
     const inline = /`(_backlog\/(?:(?:issues|bugs)\/|_archive\/(?:issues|bugs)\/)[A-Za-z0-9_./-]+)`/g;
     let token;
     while ((token = inline.exec(text))) {
```

## 修复关联

- `checks/gates/docs-links.mjs` (archive inline pointer pass)
- `tests/checks/repo-gates.test.mjs`
- `_backlog/AGENTS.md`
