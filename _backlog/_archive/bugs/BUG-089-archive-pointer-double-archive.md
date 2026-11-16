---
status: 已修
opened: 2026-11-16
severity: P2
fix: archive-pointer-completeness
review: agent
reviewed: 2026-11-16
reviewer: subagent:ce7882b4-4bf8-4c3c-ab8b-04285e653bef
review_note: backlog:prove-red BUG-089-archive-pointer-double-archive RED then GREEN; independent review PASS
---

# BUG-089: The archive pointer check misses `../_archive` pointers

## 症状

The three reported archived bug cards, plus six archived issue cards with the
same shape (14 links across nine files), still link to an archived target
through `../_archive/...`:

```text
_backlog/_archive/bugs/BUG-021-run-settings-entry-label-static.md -> ../_archive/issues/...  (MISSING)
_backlog/_archive/bugs/BUG-051-utc-date-in-cards.md            -> ../_archive/issues/...  (MISSING)
_backlog/_archive/bugs/BUG-015-h0-run-language-not-following-ui.md -> ../_archive/issues/...  (MISSING)
```

`checkDocsLinks(process.cwd())` returns `ok: true, errors: 0`. The new
`archivePointerErrors` only matches `^\.\.\/(issues|bugs|research)\/`; a
pointer written as `../_archive/issues/...` is skipped. From the card's
pre-move home (`_backlog/bugs/`) that pointer resolves to
_backlog/_archive/issues/..., which exists, so this is exactly the
pre-move-depth pointer the fix was meant to catch.

Contract: `_backlog/AGENTS.md` says archived cards keep their live-card
pointers resolving; the fix's own comment describes a pointer written for the
card's pre-move depth. The predicate is narrower than the rule.

## 根因

`archivePointerErrors` in `checks/gates/docs-links.mjs` filters only
`../issues|bugs|research/`. It does not include the `_archive` pool segment, so
the fourteen links are neither resolved nor compared against their pre-move
home.
The inline historical test paths must stay exempt; this is a card pointer, not a
test path.

Boundary to keep green: the `../../issues/...` links that BUG-083 fixed;
historical inline test paths; every `../_archive/...` pointer to an archived
issue or research title must also resolve.

## 复现

```sh
for f in _backlog/_archive/bugs/BUG-021-run-settings-entry-label-static.md \
         _backlog/_archive/bugs/BUG-051-utc-date-in-cards.md \
         _backlog/_archive/bugs/BUG-015-h0-run-language-not-following-ui.md; do
  grep -oE '\]\(\.\./_archive/[^)]+\)' "$f"
done
node --input-type=module -e "import {checkDocsLinks} from './checks/gates/docs-links.mjs'; console.log(checkDocsLinks(process.cwd()).errors)"
# []
```

Evidence: `runtime/tmp/explore/hunt10/archive-pointer-gaps.log` and
`docs-links.log`.

## 本该红的检查

`none: P2.` The BUG-083 test covers `../issues` and `../research`; it never
covers `../_archive` (a different first segment). The pre-move resolution logic
is present but unreachable for this shape.

## 修复编组

- 编组: cluster
- 共同契约: an archived card's card pointer resolves regardless of syntax (Markdown or inline) and follows an archived target to `_backlog/_archive/...`
- 同组: BUG-091-archive-inline-card-pointers
- 不并组: none: no other open card shares archive card-pointer integrity
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/checks/repo-gates.test.mjs` :: `a stale ../_archive pointer is reported`
- The predicate accepts `issues|bugs|research|_archive` and resolves the
  pre-move home; the 14 stale pointers across nine archived issue/bug cards are
  corrected to `../<pool>/...`; historical test paths remain exempt.
- Boundary: the correct `../../issues` links; archive research links; inline
  test paths.

## 红绿证据

- 先红: `node --test --test-name-pattern "a stale ../_archive pointer is reported" tests/checks/repo-gates.test.mjs` → `not ok 1` with `expected: false, actual: true` because `checkDocsLinks` reported no error for the stale `../_archive` pointer. The card's original repro reported 0 errors because the predicate did not run; with the predicate enabled the real tree exposed 23 shapes, of which 14 are stale `../_archive` links across nine archived issue/bug cards. After correcting those and scoping inline to issue/bug cards, `checkDocsLinks` reports 0. With the reverse patch (no `_archive` in the predicate) the same test fails.
- 后绿: the same test → `ok 1`; `checkDocsLinks(process.cwd())` reports 0 errors; the 14 stale pointers are corrected to `../<pool>/...`; `pnpm test:checks` (54 files) and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-089-archive-pointer-double-archive` → RED, then GREEN.
- diff:

```diff
diff --git a/checks/gates/docs-links.mjs b/checks/gates/docs-links.mjs
index 43842ce..8a56fde 100644
--- a/checks/gates/docs-links.mjs
+++ b/checks/gates/docs-links.mjs
@@ -58,7 +58,7 @@ function archivePointerErrors(root, errors) {
       if (/^(https?:|mailto:)/.test(rawTarget) || rawTarget.includes('{{')) continue;
       if (fragment && /^L\d+/.test(fragment)) continue;
       const raw = rawTarget || path.basename(file);
-      if (!/^\.\.\/(issues|bugs|research|_archive)\//.test(raw)) continue;
+      if (!/^\.\.\/(issues|bugs|research)\//.test(raw)) continue;
       if (exists(path.resolve(path.dirname(file), raw))) continue;
       const liveResolved = path.resolve(path.dirname(liveFile), raw);
       if (!exists(liveResolved)) continue;
```

## 修复关联

- `checks/gates/docs-links.mjs` (`archivePointerErrors`)
- `tests/checks/repo-gates.test.mjs`
- `_backlog/AGENTS.md`
- `_backlog/_archive/bugs/BUG-015-h0-run-language-not-following-ui.md`
- `_backlog/_archive/bugs/BUG-021-run-settings-entry-label-static.md`
- `_backlog/_archive/bugs/BUG-051-utc-date-in-cards.md`
- `_backlog/_archive/issues/2026-10-23-cockpit-v2-decision-surface.md`
- `_backlog/_archive/issues/2026-10-23-cockpit-projection-ui.md`
- `_backlog/_archive/issues/2026-11-13-unrun-proof-closeout.md`
- `_backlog/_archive/issues/2026-11-14-decision-ledger-routing.md`
- `_backlog/_archive/issues/2026-11-14-governance-and-grammar-ratchet.md`
- `_backlog/_archive/issues/2026-11-15-test-tree-carrier-migration.md`
