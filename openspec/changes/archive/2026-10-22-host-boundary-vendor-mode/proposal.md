# Proposal: host-boundary-vendor-mode

## Why

`openspec/specs/host-boundary/spec.md` states that the repository SHALL NOT use a
git submodule and that `vendor/dsh` SHALL contain no `.git` metadata. The
repository does the opposite: `.gitmodules` exists, `vendor/dsh` is a gitlink,
D1 records the submodule, and `checkVendor` fails unless
`vendor/MANIFEST.json#mode` is `submodule`. The same rejected design survives in
`openspec/config.yaml`, `package.json`, and `tools/README.md`. A fresh agent that
trusts the authority would "fix" the gate and break the pin.

## What Changes

- Replace the `host-boundary` requirement "DSH source is vendored and pinned"
  with "DSH source is a pinned submodule": gitlink commit equals the manifest
  commit, the manifest records tag/URL/init, and `vendor/dsh` stays read-only.
- Flip the scenarios: fresh clone after init passes, missing init fails, pin
  drift fails, a tracked copy instead of a gitlink fails.
- Correct the non-normative copies: `openspec/config.yaml` context,
  `package.json` description, `tools/README.md` sync-vendor wording.
- Add a keyless authority test that goes red if a carrier reverts to the
  rejected tracked-copy wording.
- 明确不做：no change to `checkVendor` behavior, no vendor upgrade, no
  `tools/sync-vendor.mjs` implementation.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `host-boundary`: the pin requirement now matches the implemented submodule.

## Impact

- Owner files: `openspec/specs/host-boundary/spec.md`, `openspec/config.yaml`,
  `package.json`, `tools/README.md`, `tests/contracts/authority.test.mjs`.
- Compatibility: no runtime behavior change; the gate already enforces the
  submodule. Only the authority text moves.
- Acceptance: `openspec validate --strict`, `pnpm verify`, `pnpm test`; the
  authority test is red on a seeded stale phrase and green after the fix.

## Decomposition

- source_issue: `_backlog/bugs/2026-10-22-host-boundary-spec-vendor-mode.md`
- change_count: 1
- why_this_many: one capability (`host-boundary`), one requirement, one landing;
  the spec and its copies must change together or the tripwire stays red.
- not_split_because: no second capability; the gate behavior is already correct.
- landing_order: 1/1

## Change Focus

- primary owner: `host-boundary`
- seam: config | host pin
- bounded question: which vendor mode is authoritative — the one in the spec or
  the one the gate enforces?
- adjacent contracts: `vendor/MANIFEST.json`, `.gitmodules`, `checkVendor`
- evidence seam: `tests/contracts/authority.test.mjs` + `pnpm verify`
- not in scope: vendor upgrade, `sync-vendor.mjs`, gate behavior
- triggered policies: evidence-and-claims; simple-reliable-control

## Approval

- approver: user instruction (2026-10-22, "推进优化")
- date: 2026-10-22
- decision: approved
- conditions: text-only correction; the vendor gate and the pin stay unchanged

## Routing

- level: L2
- owner files: `openspec/specs/host-boundary/spec.md`, `openspec/config.yaml`,
  `package.json`, `tools/README.md`, `tests/contracts/authority.test.mjs`
- single home: `vendor/MANIFEST.json` owns the pin; the spec cites it
- discovery entry: `openspec/specs/host-boundary/spec.md`
- earliest capture layer: keyless contract test
