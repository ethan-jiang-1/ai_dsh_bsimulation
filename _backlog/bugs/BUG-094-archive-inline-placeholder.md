---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: archive-inline-placeholder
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

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
