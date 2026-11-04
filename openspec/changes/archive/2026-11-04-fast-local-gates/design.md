# Design

## Context

`dev/hooks/pre-commit` ran `pnpm verify` + `pnpm test` unconditionally. A full
local pass is ~66s at low load (`pack-install` 14.6s, `pnpm test` 46s) and can
be 4–18 minutes when an unrelated 200-process workload pushes load above 100.
Most of the 2026-11-04 commits were the open/archive half of a change: markdown,
cards, and spec deltas that cannot change the tarball.

`tests/checks/install-gate.test.mjs` called `checkPackInstall` directly, so the
real install ran in both `pnpm verify` and `pnpm test`. The earlier `a931656`
commit already argued that one proof twice is cost, not coverage; the test had
survived that argument. Deleting the test would also delete the spec-trace proof
for the `distribution` install requirement, so the test stays and reuses a fresh
verify report for the same staged tree.

`.github/workflows/release-canary.yml` already runs `verify`, `test`, and
`test:coverage` on push/PR, so the local pre-commit does not need to be the only
full gate.

## Goals / Non-Goals

**Goals:**

- docs/intent/archive commits run every gate that can detect their failure,
  without the pack gates or the test suite;
- code/test/config commits still run full `verify` + `test`;
- pre-push runs the full pair;
- the real install is proven once per full verify, not twice;
- skipped gates are visible in the CLI and the report.

**Non-Goals:**

- selecting test files by path (a second map to maintain);
- caching a gate result across commits (can hide environment drift);
- removing a gate from the full surface, or changing CI;
- making the pre-commit hook the only gate.

## Decisions

### D1 — fast verify is a named gate selection, not a silent subset

`verify.mjs --skip-pack` removes only `pack-artifact` and `pack-install`.
`runAllGates(root, gateList, { skip })` filters the named gates, returns
`skipped`, and the report/CLI print `SKIP`. A fast pass is explicit; it is never
reported as `pnpm verify`.

### D2 — classify by surface, not by test map

The hook treats only `_backlog/`, `openspec/`, `docs/`, root `*.md`, and
`_dist/*.md` as docs. Everything else (tests, fixtures, `checks/`, `packages/`,
`dev/`, config, `_dist` binaries) is full. The classifier is one `grep -vqE`
over the staged set; a test asserts both hook branches exist.

### D3 — pre-push is the full local backstop

`dev/hooks/pre-push` runs `pnpm verify` + `pnpm test`. CI repeats verify, test,
and coverage. A fast commit is therefore a local convenience, not the proof of
record.

### D4 — one install execution on the common path

`pack-install` in `pnpm verify` produces the real tarball install and writes its
result into the verify report, keyed by the staged tree (`git write-tree`) and
time. The install test reuses that gate result for the same tree within 30
minutes; without one it runs `checkPackInstall` itself. The spec-trace proof and
the `pnpm test`-alone path stay valid; the common pre-commit/pre-push path pays
for the smoke once.

## Alternatives

- **Keep full pre-commit, only delete install-gate.** Saves ~15s at low load but
  leaves the 46s suite on every docs commit; under load the pack gate still
  dominates.
- **Add pre-push only.** Does not reduce commit cost.
- **Path-to-suite selection.** Rejected: a maintained mapping is a second test
  map and misses cross-suite effects; full test on code is cheap enough.
- **Cache pack-install by content digest.** Rejected: the key must include the
  host, Node, environment, and smoke script; a stale pass could hide a broken
  environment.
- **Delete the install test and rely on verify/CI.** Rejected: it removes the
  `distribution` spec-trace proof and the `pnpm test`-alone fallback.
- **Drop the install proof from both hooks and rely on CI.** Rejected: no local
  install proof before push, and CI is not always available to every clone.

## Risks / Trade-offs

- **A docs-only commit can still break a code path** through a generated file;
  the classifier is deliberately narrow and the full pair runs at pre-push/CI.
- **A skipped pack gate is invisible if the output is truncated**; the report
  stores `skipped` and the CLI prints it, and `tests/checks/local-gates.test.mjs`
  pins the skip list.
- **Hooks can be bypassed** with `--no-verify`; that was already true, and the
  pre-push/CI backstop remains.
- **The pre-push hook adds ~60s to a push**; that is the intended one full proof.

## Migration Plan

`core.hooksPath=dev/hooks` already picks up the new `pre-push`. No data or
schema migration. A developer with an old hook copy must re-source the checkout
or re-run the hook install.
