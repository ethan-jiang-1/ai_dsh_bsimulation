---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: none
---

# BUG-083: Three archived cards link to a missing live card path

## 症状

From `_backlog/_archive/bugs/`, three cards link
`../issues/2026-11-12-exploratory-run-settings.md`. That relative path resolves to
`_backlog/_archive/issues/...`, which does not exist. The other 17 archived cards that
reference the same live card use `../../issues/...` and resolve correctly.

`checkDocsLinks` reports 0 errors because `checks/gates/docs-links.mjs` deliberately
skips `_backlog/_archive/` and `openspec/changes/archive/` (“Archive is history”).
Nothing else checks these links, so the three are invisible.

Contract: `_backlog/AGENTS.md` defines the archive move; a card’s source link should
still point at its live card. The archive skill/README says archived cards keep the old
header, not broken references.

## 根因

The bug cards moved from `_backlog/bugs/` to `_backlog/_archive/bugs/` (one directory
deeper). Three links were written for the old depth (`../issues/...`) and not updated to
`../../issues/...`. `docs-links` intentionally excludes the archive, so there is no gate
to catch a link that breaks during a later move; the exclusion is reasonable for old
test paths, but it also hides pointer rot.

Boundary to keep green: the three fixed links; the 17 correct links; the archive’s
historical test paths must remain exempt from the live inline-path check.

## 复现

```sh
for f in _backlog/_archive/bugs/BUG-014-h0-bind-needs-working-directory.md \
         _backlog/_archive/bugs/BUG-022-session-binding-steals-run.md \
         _backlog/_archive/bugs/BUG-025-settings-locale-retry-after-unmount.md; do
  d=$(dirname "$f")
  test -e "$d/../issues/2026-11-12-exploratory-run-settings.md" && echo "exists $f" || echo "MISSING $f"
done
```

Evidence: `runtime/tmp/explore/move-audit/probe-archive-links.log` (three `MISSING`);
`checkDocsLinks(process.cwd())` returns `ok: true, errors: 0`.

## 本该红的检查

`none: P2.` `docs-links`’s archive exemption is intentional for old test paths; there is
no narrower check that archive **pointers** still resolve. The gate needs a link-only
archive pass, or the three links need a one-time fix with a recorded exemption.

## 修复编组

- 编组: solo
- 不并组: BUG-081/082 are proof/mutant guards; this is archive pointer integrity.

## 修好判据

- 永久回归: `tests/checks/repo-gates.test.mjs` :: `archive card pointers resolve without re-checking historical test paths`
- The three links use `../../issues/...`; a link-only archive check (or a documented
  exception) makes a broken pointer visible without flagging old inline test paths.
- Boundary: live `docs-links` behavior unchanged; archive history not rewritten beyond
  the broken pointers.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `_backlog/_archive/bugs/BUG-014-h0-bind-needs-working-directory.md`
- `_backlog/_archive/bugs/BUG-022-session-binding-steals-run.md`
- `_backlog/_archive/bugs/BUG-025-settings-locale-retry-after-unmount.md`
- `checks/gates/docs-links.mjs`
- `_backlog/AGENTS.md`
