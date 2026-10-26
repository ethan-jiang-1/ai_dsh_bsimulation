# BUG-013: release artifact gate accepts untracked files under the declared surface

> 严重级别: P0 | 发现: 2026-10-26 | 状态: 已修 
> 修复: 2026-10-26-install-coexistence-hardening

## 症状

With an untracked `packages/bizsim-pack/src/.canary-untracked.txt`,
`checkPackArtifact()` returns `ok: true` and the tarball file list contains the
file. An untracked case created under `src/` or `workspace/` therefore reaches a
release tarball while `pnpm verify` stays green.

## 根因

`artifactViolations` checks required paths, forbidden prefixes/suffixes, and a
minimum count, but never compares the packed file list with `git ls-files` or
requires a clean tree. `pnpm pack` includes untracked files that match `files`.

## 复现

```sh
printf 'canary\n' > packages/bizsim-pack/src/.canary-untracked.txt
node --input-type=module -e "import {checkPackArtifact} from './checks/release/artifact.mjs'; console.log(checkPackArtifact(process.cwd()))"
git status --short packages/bizsim-pack/src/.canary-untracked.txt
rm packages/bizsim-pack/src/.canary-untracked.txt
```

## 修好判据

- The artifact gate computes the expected surface from tracked files, plus npm's
  unconditional `package.json`/`README.md`/`LICENSE` entries, and reports every
  undeclared or untracked packed path.
- A temp-repo test with an untracked `src` file is red; a clean temp-repo pack
  is green; `export-dist` refuses a dirty tree with an actionable message.
- `bsim init`/`index` cannot seed the pack (BUG-011) so the release gate has
  less to catch, but still catches manually placed files.

## 修复关联

- none (0-change direct edit)
