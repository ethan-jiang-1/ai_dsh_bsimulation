---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-665: Nine gates surface a raw EISDIR instead of data when a required artifact is a directory

## 症状

Replacing an artifact with a directory makes `bsim check --gate <name>` print `FAIL <gate>` plus exactly `- gate crashed: EISDIR: illegal operation on a directory, read` for brief, assessment, panel, pev, final, sources, scenario, frame and record.

Contract: `CHARTER.md:24` — "a gate returns data, never a raw fs exception"; `openspec/specs/run/gates/spec.md:106,111` — required paths "exist strictly as regular files ... failing cleanly on directory swaps", and the failure must name G17/G18, the wrong file kind, or the `state:` error "without crashing"; `src/lib/read.ts:148-149` — a failed read "names the artifact and the class of failure, never a kernel errno".

## 根因

Each gate calls `caseFiles.exists(path)` then `files.read(path)`; `exists` is true for a directory and `read` throws `EISDIR`, which `evaluateGate` converts into `gate crashed: <errno>`. `caseFiles.kind()` already distinguishes `dir`, and `isArtifactReadError` already classifies these. Boundary: a missing artifact keeps its absent-notice and a regular unreadable file keeps its grammar/read error naming the artifact. Falsifier: after the fix a directory swap must fail with the wrong-file-kind message and no errno, while the missing-file message is unchanged.

## 复现

```sh
copy a green reviewed run, `rm assessment/ASSESSMENT.md && mkdir assessment/ASSESSMENT.md`, then `bsim check <run> --gate brief` -> observed `- gate crashed: EISDIR: illegal operation on a directory, read`. Repeat for the other eight artifacts/gates.
```

## 本该红的检查

The artifact gates have negative tests for missing and malformed files, but none for a directory at the artifact path, so the wrong-file-kind branch has no red shape.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

A directory (or other non-regular entry) at a required artifact path fails the gate with a data error naming the artifact and "not a regular file" (or G17/G18), with no kernel errno and no `crashed` prefix; the missing-file and malformed-file messages are unchanged. Boundary: a legitimate unreadable regular file keeps its classified error.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a directory swapped for an artifact fails each gate as data, not a crashed errno`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/*.ts`, `packages/bizsim-pack/src/lib/read.ts`, `tests/lib/gates/gate-strength.spec.ts`
