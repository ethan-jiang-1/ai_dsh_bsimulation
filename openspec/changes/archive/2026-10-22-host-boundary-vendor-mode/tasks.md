# Tasks

## 1. Reproduce and flip

- [x] 1.1 Red: `node --test tests/contracts/authority.test.mjs` fails on five
      stale claims.
- [x] 1.2 Write the `host-boundary` delta: REMOVE the tracked-copy requirement,
      ADD the submodule requirement (gitlink + manifest pin).
- [x] 1.3 Correct `openspec/config.yaml`, `package.json`, `tools/README.md`.
- [x] 1.4 `openspec validate host-boundary-vendor-mode --strict`.

## 2. Land

- [x] 2.1 `openspec archive host-boundary-vendor-mode --yes`; confirm the spec
      merged and the hypothesis scenarios match `checkVendor`.
- [x] 2.2 `pnpm verify`, `pnpm test`, and the authority test green.

## Delivery Record

- 外部行为: authority carriers now state the pinned submodule (gitlink + MANIFEST
  pin); no runtime behavior change.
- 影响面: host-boundary spec, openspec/config.yaml, package.json, tools/README,
  docs/design/10-architecture.md, tests/contracts/authority.test.mjs.
- 实际跑了什么: authority test red (5 stale claims) then green; `openspec
  validate --strict` valid; `openspec archive --yes` merged +1/-1; `pnpm verify`
  PASS 9/9; `pnpm test` 28/28; Markdown link sweep 1 broken (the known
  next-wave-plan link, fixed in P1).
- 未执行的检查: no vendor re-init/upgrade, no `tools/sync-vendor.mjs`; the change
  is text-only by design.

## Deviation Register

- deviation: MODIFIED was rejected by archive validation (the requirement title
  and scenarios no longer matched after the correction), so the delta uses
  REMOVED + ADDED with a Migration note.
  basis: OpenSpec replaces a MODIFIED block wholesale; keeping the old title or
  scenarios would have preserved the rejected contract.
  landing place: `openspec/changes/archive/2026-10-22-host-boundary-vendor-mode/specs/host-boundary/spec.md`.
