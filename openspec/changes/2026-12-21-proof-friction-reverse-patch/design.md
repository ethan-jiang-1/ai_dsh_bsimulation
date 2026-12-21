# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-049 (one change, not per file), R-052 (public-seam proof), R-053 (no baseline relaxation), R-057 (no hardcoded gate/command arrays); no new rejected route.

## Goals / Non-Goals

- Goal: one card-scoped reverse-patch generator that validates with `git apply --check`, and a per-change `归属文件` manifest so a shared commit no longer makes `影响面` reconcile against the union diff.
- Non-Goal: no change to `prove-red` runtime behavior, no second trusted ledger, no vendor edit.

## Decisions

- Chose the per-change changed-files manifest (`Delivery Record.归属文件`) over a "one change per commit" rule: shared-commit waves are legitimate; the manifest is per-change data inside the existing Delivery Record, not a second ledger. Every named file must be in the change's git diff; when the field is absent behavior is unchanged.
- The default path list drops `tests/` hunks and the permanent regression so the patch is the fix only.
- The manifest narrows only `impactReconciliationErrors` (`影响面` attribution). `conformsToErrors` and `skipSpecsRuntimeErrors` still read the full git-derived set, so a manifest cannot self-attest away a shipped-pack file the change actually touched.
- `reverse-patch` resolves the base from the commit that opened the change (first add of its `.openspec.yaml`; archived changes end at the archive-add commit, HEAD for active), runs `git diff -R <base>..<end> -- <paths>`, defaults the paths to the change's `影响面` minus `tests/` (repeatable `--path` overrides), and validates with `git apply --check` before printing.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `归属文件` manifest | no field → old union behavior | names a file not in the git diff → error | archived change (archive-add commit end) | active change (HEAD end) | n/a (repo tooling) | rerun after fix |

## Alternatives

- "按 change 独立提交/归档" rule: not chosen because shared commits already happen and a commit-shape gate would reject historical waves; the manifest is local and testable.
- `prove-red`-driven hunk search to pick a subset: too complex; path scoping plus review covers the observed cases.
- Promote to openspec/rejected/: no (repo tooling local rule; no durable rejected route)

## Risks / Trade-offs

- A manifest could hide a file if its author lies; it must be a subset of the git diff and the reviewer sees it.
- The default base assumes the change's work starts after the commit that opened it; `--base` overrides it.

## Migration Plan

- none
