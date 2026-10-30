# Tasks

## 1. Align the deployment and distribution text

- [x] 1.1 Write `specs/deployment/spec.md` with MODIFIED `Setup creates an isolated home and web profile`, `Case data stays outside the pack`, and `Setup can install a release tarball`.
- [x] 1.2 Write `specs/distribution/spec.md` with REMOVED `Installation into an existing profile is explicit` and ADDED `An existing profile installs the pack explicitly`; keep install/uninstall, drop doctor readiness.
- [x] 1.3 Confirm `docs/spec-trace.md` still has one row per requirement; rename the distribution row after archive.

## 2. Verify and record

- [x] 2.1 Run `pnpm openspec:check` and record the result.
- [x] 2.2 Run `pnpm verify` and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; the deployment and distribution text now names the landed case-root, resolver, tarball, and doctor owners.
- 影响面: `openspec/specs/deployment/spec.md` and `openspec/specs/distribution/spec.md` after archive; no code, trace-row, or case-data change.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only removes duplicate ownership and aligns text with D65/D67/D71; no behavior or proof changed.
