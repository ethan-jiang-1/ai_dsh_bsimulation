---
status: 已修
opened: 2026-11-16
severity: P2
fix: archive-pointer-integrity
review: agent
reviewed: 2026-11-16
reviewer: subagent:fab73c00-71e9-4b37-b8e1-dbd82134fe32
review_note: backlog:prove-red BUG-083-archive-links-broken-after-move RED then GREEN; independent review PASS
---

# BUG-083: Archived cards keep pointers written for their pre-move depth

## 症状

From `_backlog/_archive/`, eight Markdown pointers are written for the card's
pre-move depth (`../issues/...` or `../research/...`). Each resolves under
`_backlog/_archive/...` instead of the live pool. The reported three are
`BUG-014`, `BUG-022`, and `BUG-025` →
`../issues/2026-11-12-exploratory-run-settings.md`; the same class also leaves
`2026-11-14-governance-and-grammar-ratchet.md` with the three
`../research/2026-11-14-governance-ratchet/...` evidence links and one README
link, and `2026-11-15-lib-group-vocabulary.md` with
`../research/2026-11-15-subdir-vocabulary/README.md`. The other archived cards
that reference the same live card use `../../issues/...` and resolve correctly.

`checkDocsLinks` reports 0 errors because `checks/gates/docs-links.mjs`
deliberately skips `_backlog/_archive/` and `openspec/changes/archive/`
("Archive is history"). Nothing else checks these pointers, so the eight are
invisible.

Contract: `_backlog/AGENTS.md` defines the archive move; a card's source link
should still point at its live card. The archive skill/README says archived
cards keep the old header, not broken references.

## 根因

The cards moved from `_backlog/<pool>/` to `_backlog/_archive/<pool>/` (one
directory deeper). Links written for the old depth are now one `../` short. The
same class covers both pools: three `../issues/...` bug-card links and five
`../research/...` issue-card links. `docs-links` intentionally excludes the
archive, so there is no gate to catch a pointer that breaks during a later move;
the exclusion is reasonable for old test/source paths, but it also hides
live-card pointer rot.

Boundary to keep green: the eight fixed pointers; the correct `../../...`
pointers; the archive's historical source/test Markdown links (183 old-depth
occurrences) must remain exempt from the live inline-path check and are not
rewritten. `openspec/changes/archive/` stays exempt.

## 复现

```sh
node --input-type=module - <<'JS'
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const archive = path.join(root, '_backlog/_archive');
const stale = [];
for (const file of fs.readdirSync(archive, { recursive: true })) {
  if (!String(file).endsWith('.md')) continue;
  const p = path.join(archive, String(file));
  for (const m of fs.readFileSync(p, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
    const raw = m[1].split('#')[0];
    if (!/^\.\.\/(issues|bugs|research)\//.test(raw)) continue;
    const live = path.join(root, '_backlog', raw.replace(/^\.\.\//, ''));
    if (!fs.existsSync(path.resolve(path.dirname(p), raw)) && fs.existsSync(live)) {
      stale.push(`${path.relative(root, p)} -> ${raw}`);
    }
  }
}
console.log(stale.join('\n'));
console.log(`stale=${stale.length}`);
JS
# stale=8; checkDocsLinks(process.cwd()) returns ok: true, errors: 0
```

## 本该红的检查

`none: P2.` `docs-links`'s archive exemption is intentional for old
test/source paths; there is no narrower check that archive **card pointers**
still resolve. The gate needs a link-only archive pass scoped to
`../issues|bugs|research/...` targets with a live counterpart, or the eight
pointers need a one-time fix with a documented exemption.

## 修复编组

- 编组: solo
- 不并组: BUG-081/082 are proof/mutant guards; this is archive pointer integrity.

## 修好判据

- 永久回归: `tests/checks/repo-gates.test.mjs` :: `archive card pointers resolve without re-checking historical test paths`
- The eight stale pointers use one more `../`; the archive pass resolves only
  `../issues|bugs|research/...` links that have a live counterpart. Historical
  source/test Markdown links (183 old-depth occurrences) stay exempt and are not
  rewritten.
- Boundary: live `docs-links` behavior unchanged; `openspec/changes/archive/` is
  not scanned; archive history is not rewritten beyond the eight pointers.

## 红绿证据

- 先红: the BUG-083 reproduction script printed `stale=8`; `node --test --test-name-pattern "archive card pointers resolve without re-checking historical test paths" tests/checks/repo-gates.test.mjs` → `not ok 1` with `expected: false, actual: true` because `checkDocsLinks` returned no error for the stale `../issues` pointer. With the reverse patch (the archive pass call removed) the same test fails at the same assertion.
- 后绿: the same test → `ok 1`; the reproduction script prints `stale=0`; `checkDocsLinks(process.cwd())` returns `{ ok: true, errors: [] }`; `pnpm test:checks` → 54 files pass; `pnpm openspec:check` → PASS.
- 变异: `pnpm backlog:prove-red BUG-083-archive-links-broken-after-move` → RED, then GREEN.
- diff (the archive pass call is the reverse mutation; the helper stays so the test loads and fails on its assertion):

```diff
diff --git a/checks/gates/docs-links.mjs b/checks/gates/docs-links.mjs
index d52bb83..3387177 100644
--- a/checks/gates/docs-links.mjs
+++ b/checks/gates/docs-links.mjs
@@ -126,6 +126,5 @@ export function checkDocsLinks(root) {
       }
     }
   }
-  archivePointerErrors(root, errors);
   return { ok: errors.length === 0, errors };
 }
```

## 修复关联

- `_backlog/_archive/bugs/BUG-014-h0-bind-needs-working-directory.md`
- `_backlog/_archive/bugs/BUG-022-session-binding-steals-run.md`
- `_backlog/_archive/bugs/BUG-025-settings-locale-retry-after-unmount.md`
- `_backlog/_archive/issues/2026-11-14-governance-and-grammar-ratchet.md`
- `_backlog/_archive/issues/2026-11-15-lib-group-vocabulary.md`
- `checks/gates/docs-links.mjs`
- `tests/checks/repo-gates.test.mjs`
- `_backlog/AGENTS.md`
