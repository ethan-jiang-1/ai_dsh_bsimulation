---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: archive-pointer-completeness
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

未落地：修复后补先红/后绿/变异。

## 修复关联

- `checks/gates/docs-links.mjs` (archive inline pointer pass)
- `tests/checks/repo-gates.test.mjs`
- `_backlog/AGENTS.md`
