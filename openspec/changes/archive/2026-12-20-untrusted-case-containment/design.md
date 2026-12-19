# Design

## Context

- Checked rejected: R-019 (one state writer / no path escape), R-023 (human-owned files), R-029 (restricted egress); no new rejected route.
- This change repairs the canonical containment and archive-boundary family. Bounded parser budgets are in `2026-12-20-bounded-untrusted-parsing`.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-821 | `jump -> a/b/c`, path `jump/../../outside-secret.txt` | `readTextResult` and `caseFiles.list` read outside the case via lexical collapse | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: symlink plus dotdot containment cannot read or list outside a case |
| BUG-822 | tampered export tar with 0o755 `bin/bsim` + `session.v4.jsonl` | import preserves executable shim and extracts session log | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: importCase strips executable bits and refuses embedded session logs |
| BUG-829 | tampered archive state.run_id `../../escaped-case` + sidecar original_basename `..`; NFC/NFD tar pair | restore writes outside workspace; readTar accepts two colliding names | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: case restore stays inside runs and tar reader rejects NFC/NFD collisions |

## Goals / Non-Goals

- Goal: every case boundary read/import/restore uses canonical targets plus validated names; no executable imported file, no session evidence, no unicode collision.
- Non-Goal: parser budget fixes (separate change) or changing user-facing export format.

## Decisions

1. **Canonical target (`BUG-821`)**: `assertContainedPath` returns `canonicalTarget` as `target`, so all `caseFiles` read/list/exists/stat users cannot operate on the lexical `..` path that pointed outside; walker still rejects symlink escapes.
2. **Import sanitization (`BUG-822`)**: every imported file is written 0o644 (no special 0o755 for `bin/bsim`) and manifest entries whose basename is a DSH session log are not extracted. Hash verification still runs for all manifest files.
3. **Restore safe leaf (`BUG-829`)**: only `original_basename === path.basename(original_basename)` and not `.`/`..` is accepted when `--to` is omitted; otherwise fail closed. Workspace/target anchor is derived from the archive's actual `<workspace>/runs/.archive` location, not from tampered `run_id`/candidate.
4. **Unicode collision (`BUG-829`)**: duplicate check lowercases `rel.normalize('NFC')`; NFC vs NFD names collide and throw.

## Alternatives

- Promote to openspec/rejected/: no (existing containment/archive requirements already specify the boundary)
- Alternative not chosen: compare raw path strings only or rely on tar extraction to skip duplicates; both leave symlink-dotdot and Unicode alias bypasses.

## Risks / Trade-offs

- Returning canonical target may alter legitimate internal symlink resolution path output, but it points to the actual allowed file and existing symlink tests remain covered.
- Import now drops bundled session logs (only untrusted evidence) and strips execute bits; legitimate case files keep original content and hashes.

## Migration Plan

none
