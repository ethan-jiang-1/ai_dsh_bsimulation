# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1169` | edit tracked `.gitignore` / `.nvmrc` / `vendor/README.md` | digests unchanged → stale HIT | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `closeout digests include tracked root inputs the covered suites read` |
| `BUG-1170` | `chmod -x tools/dev/run-silent.sh` | codeDigest unchanged | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `closeout digests include executable file mode bits` |
| `BUG-1171` | reverse patch hunk removes `-- note` | patchPaths includes `note`; resetTouched aborts | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `patchPaths ignores hunk content lines that look like diff headers` |
| `BUG-1193` | `* 变异:` / `-  变异:` or earlier section `- 变异:` | writer throws or rewrites the wrong line | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `writeProveRedMutation accepts alternative bullets and only rewrites the evidence section` |
| `BUG-1194` | card id has `pending`/`failed`/`todo` | generated note is invalid for the archive | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `writeProveRedMutation writes a valid note for card ids with negative words` |
| `BUG-1195` | no git diff → fail-safe closeout plan | runs test:coverage | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `the no-git closeout fallback plan runs test instead of test:coverage` |
| `BUG-1172` | edit gitignored `vendor/dsh/**/lib/types/*.d.ts` | digests and vendor status unchanged | `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `closeout digests include gitignored vendor lib/types declarations` |

## Context

- Receipts live in `tools/dev/closeout-receipt.ts`; the prove-red writer in `tools/backlog/prove-red.ts`; closeout fail-safe in `tools/openspec/closeout.ts`; archive note validator in `tools/openspec/archive-change.ts`.
- `hashFileList` was content-only; receipt file lists were fixed roots; patchPaths matched every line; writer regex was unbounded and anchored to one hyphen; fallback still used the disabled lane.
- Checked rejected: none: no active route for these tooling fixes.

## Goals / Non-Goals

- Digest every suite-read input (tracked unclassified root files, vendor type declarations), include executable mode; parse patches structurally; write evidence mutation inside the evidence section with a valid note; use `test` for no-diff fallback.
- Non-goal: touching shipped pack surface.

## Decisions

- After building the three file lists, add `unclassified = trackedAll - (codeFiles ∪ docsFiles)` and `vendorTypes` (walked from `vendor/dsh/packages`, skipping node_modules/dot dirs) to all three before hashing.
- `hashFileList` adds `st.mode & 0o7777` to the file hash input.
- patchPaths only reads header lines; after `@@` it skips until `diff --git` resets.
- `writeProveRedMutation` locates the `## 红绿证据` section, checks `field(body, '变异')`, rewrites only the matching `[-*] 变异:` line. If the note contains a negative word from the id, use the short `BUG-NNN` form.
- `isValidProveRedNote` exported for assertion; `inspectCloseout` no-diff plan uses `test`; README fact updated.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `computeCloseoutDigests` | no git → null | unreadable → null | old receipt deep digest → MISS | new tree → new digest | n/a | pure |
| `patchPaths` | no headers → [] | malformed hunk → header only | old matcher → extra path | fixed → header only | n/a | pure |
| `writeProveRedMutation` | missing section → throw | missing 变异 → throw | `* 变异` now accepted | normal | n/a | idempotent |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| closeout digest walk | path joins root | lstat ENOENT → deleted marker |
| vendor types walk | skip node_modules/dot | unreadable throws → digest null |

## Alternatives

- Promote to openspec/rejected/: no (local tooling fixes)

## Risks / Trade-offs

- Broader digest coverage invalidates old receipts more often (correctness-first; MRU cache will refill).
- Walking 3808 vendor type declarations adds a small cost per digest computation.

## Migration Plan

none
